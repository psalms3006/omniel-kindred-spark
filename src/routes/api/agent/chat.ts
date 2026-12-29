import { createFileRoute } from "@tanstack/react-router";
import {
  AgentOrchestrator,
  type AgentConfig,
  type AgentDependencies,
  SessionRegistry,
  DEFAULT_SESSION_CONFIG,
  DEFAULT_PERMISSION_CONFIG,
  type PageContext,
} from "@/lib/agent";
import { searchSite, readSitePage } from "@/lib/site-content";
import { processEnquiry, type EnquiryDeps } from "@/lib/enquiry-handler";
import { getConfig } from "@/lib/automation/runtime-env";
import { processWaitlistSignup, type WaitlistDeps } from "@/lib/waitlist-handler";
import { contactEmail, siteUrl } from "@/lib/omniel";

/**
 * POST /api/agent/chat
 *
 * Text-based conversational agent endpoint. Receives a visitor message plus
 * the current page context, runs it through the agent orchestrator, and
 * returns a response (or a pending client action / permission request).
 *
 * Session memory is held in an in-memory SessionRegistry keyed by session ID.
 * Each session ID maps to its own isolated memory — visitors cannot access
 * each other's conversations.
 *
 * Client-side action flow:
 *   1. Client sends message → server returns { kind: "client_action", action }
 *   2. Client executes the action in the browser
 *   3. Client sends { message, sessionId, actionResult: { actionId, ok, result } }
 *   4. Server replays the message with the tool result and returns the final response
 *
 * Permission flow:
 *   1. Server returns { kind: "permission_request", permissionRequestId }
 *   2. Client asks the visitor to approve/deny
 *   3. Client sends { permissionRequestId, approved: true/false }
 *   4. Server records the decision and tells the client to resend the message
 */

const sessionRegistry = new SessionRegistry(DEFAULT_SESSION_CONFIG);

// Pending client-side tool calls awaiting browser execution results.
// Keyed by action ID. Stores the session ID and original message so the
// result can be replayed through the orchestrator.
const pendingActions = new Map<string, {
  sessionId: string;
  message: string;
  pageContext: PageContext;
  toolId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
}>();

// Pending permission requests awaiting visitor approval/denial.
const pendingPermissions = new Map<string, {
  sessionId: string;
  message: string;
  pageContext: PageContext;
  toolName: string;
  resolved: boolean;
  approved: boolean | null;
}>();

function buildAgentConfig(): AgentConfig {
  const apiKey =
    typeof process !== "undefined" && process.env.ANTHROPIC_API_KEY
      ? process.env.ANTHROPIC_API_KEY
      : undefined;

  return {
    knowledgeBase: {
      kbPath: "/knowledge_base.md",
      maxChunks: 5,
      maxChunkChars: 800,
    },
    sessionMemory: DEFAULT_SESSION_CONFIG,
    permission: DEFAULT_PERMISSION_CONFIG,
    model: {
      provider: "anthropic",
      model: "claude-3-5-sonnet-20241022",
      apiKey,
      baseUrl: "https://api.anthropic.com",
      maxTokens: 1000,
      temperature: 0.7,
    },
    siteUrl,
    contactEmail,
  };
}

/** Execute a server-side tool on behalf of the agent. */
async function executeServerTool(tool: {
  id: string;
  name: string;
  args: Record<string, unknown>;
}): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  try {
    switch (tool.name) {
      case "search_website": {
        const query = typeof tool.args.query === "string" ? tool.args.query : "";
        const page = typeof tool.args.page === "string" ? tool.args.page : undefined;

        if (page) {
          const found = readSitePage(page);
          if (found) {
            return {
              ok: true,
              result: `From the OMNIEL website page ${found.path} ("${found.title}"):\n\n${found.text}`,
            };
          }
          return {
            ok: false,
            error: `Page "${page}" not found on the OMNIEL website.`,
          };
        }

        if (!query) {
          return { ok: false, error: "No search terms were given." };
        }

        const hits = searchSite(query);
        if (hits.length === 0) {
          return {
            ok: true,
            result: `The OMNIEL website has nothing about "${query}".`,
          };
        }

        const body = hits
          .map((h) => `PAGE ${h.path} ("${h.title}")\n${h.excerpt}`)
          .join("\n\n---\n\n");
        return { ok: true, result: body };
      }

      case "submit_enquiry": {
        const deps: EnquiryDeps = {
          toEmail:
            getConfig("OMNIEL_ENQUIRY_EMAIL", undefined as unknown as Request) ||
            contactEmail,
          origin: "assistant",
        };

        const resendKey =
          typeof process !== "undefined" && process.env.RESEND_API_KEY
            ? process.env.RESEND_API_KEY
            : undefined;
        const fromEmail =
          typeof process !== "undefined" && process.env.RESEND_FROM_EMAIL
            ? process.env.RESEND_FROM_EMAIL
            : undefined;
        if (resendKey) deps.resendApiKey = resendKey;
        if (fromEmail) deps.fromEmail = fromEmail;

        const outcome = await processEnquiry(tool.args as Record<string, unknown>, deps);
        return {
          ok: outcome.status === 200,
          result: outcome.body,
          error: outcome.status !== 200 ? String(outcome.body.error) : undefined,
        };
      }

      case "join_waitlist": {
        const resendKey =
          typeof process !== "undefined" && process.env.RESEND_API_KEY
            ? process.env.RESEND_API_KEY
            : undefined;
        const fromEmail =
          typeof process !== "undefined" && process.env.RESEND_FROM_EMAIL
            ? process.env.RESEND_FROM_EMAIL
            : undefined;
        const tokenSecret =
          typeof process !== "undefined" && process.env.WAITLIST_TOKEN_SECRET
            ? process.env.WAITLIST_TOKEN_SECRET
            : undefined;

        if (!resendKey || !fromEmail || !tokenSecret) {
          return {
            ok: false,
            error: "The waitlist is not configured on the server.",
          };
        }

        const { createResendWaitlistStore, createResendEmailSender } = await import(
          "@/lib/waitlist-resend"
        );

        const deps: WaitlistDeps = {
          store: createResendWaitlistStore({ apiKey: resendKey }),
          sendEmail: createResendEmailSender({
            apiKey: resendKey,
            from: fromEmail,
            replyTo: contactEmail,
          }),
          tokenSecret,
          siteUrl,
        };

        const result = await processWaitlistSignup(
          tool.args as Record<string, unknown>,
          deps,
        );
        if (!result.ok) {
          return { ok: false, error: result.error };
        }
        return { ok: true, result: { status: result.status, email: result.email } };
      }

      default:
        return { ok: false, error: `Unknown server tool: ${tool.name}` };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Re-process a message after a client-side action result, feeding the tool
 *  result back to the model for the final response. */
async function replayWithActionResult(
  sessionId: string,
  originalMessage: string,
  pageContext: PageContext,
  actionId: string,
  ok: boolean,
  result?: unknown,
  error?: string,
): Promise<Response> {
  const config = buildAgentConfig();
  const orchestrator = new AgentOrchestrator(config, {
    sessionRegistry,
    executeServerTool,
  });

  // The orchestrator's processMessage starts fresh — it doesn't know about
  // the prior tool call. To feed the tool result back, we need to reconstruct
  // the conversation. For simplicity in this implementation, we re-process
  // the original message and include the action result as context in the
  // page context's visible text, so the model is aware of what happened.
  //
  // A more complete implementation would store the full message history per
  // session and replay it with the tool result injected.
  const augmentedPageContext: PageContext = {
    ...pageContext,
    visibleText:
      pageContext.visibleText +
      `\n\n[Agent action result: ${ok ? "succeeded" : "failed"} ${
        error ? `(${error})` : ""
      }${result ? ` — ${JSON.stringify(result)}` : ""}]`,
  };

  try {
    const result2 = await orchestrator.processMessage(
      sessionId,
      originalMessage,
      augmentedPageContext,
    );

    return new Response(
      JSON.stringify({
        sessionId,
        kind: result2.kind,
        turn: result2.turn,
        messages: result2.messages,
        ...(result2.kind === "client_action" && { action: result2.action }),
        ...(result2.kind === "permission_request" && {
          permissionRequest: result2.request,
          permissionRequestId: result2.request.id,
        }),
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (err) {
    console.error("[agent/chat] replay error:", err);
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Replay failed.",
        sessionId,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}

export const Route = createFileRoute("/api/agent/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: {
          message?: string;
          sessionId?: string;
          pageContext?: PageContext;
          actionResult?: {
            actionId: string;
            ok: boolean;
            result?: unknown;
            error?: string;
          };
          permissionRequestId?: string;
          approved?: boolean;
        };

        try {
          body = (await request.json()) as typeof body;
        } catch {
          return new Response(JSON.stringify({ error: "Invalid JSON body." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        // --- Permission approval/denial ---
        if (body.permissionRequestId && typeof body.approved === "boolean") {
          const entry = pendingPermissions.get(body.permissionRequestId);
          if (!entry) {
            return new Response(
              JSON.stringify({ error: "Unknown permission request." }),
              { status: 404, headers: { "Content-Type": "application/json" } },
            );
          }

          entry.resolved = true;
          entry.approved = body.approved;

          if (body.approved) {
            return new Response(
              JSON.stringify({
                ok: true,
                approved: true,
                message:
                  "Permission granted. Please resend your request and I will proceed.",
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }

          return new Response(
            JSON.stringify({
              ok: true,
              approved: false,
              message: "Permission denied. I will not proceed with that action.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        // --- Client action result ---
        if (body.actionResult) {
          const { actionId, ok, result, error } = body.actionResult;
          const sessionId = body.sessionId;
          if (!sessionId) {
            return new Response(
              JSON.stringify({ error: "sessionId required with action result." }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }

          const entry = pendingActions.get(actionId);
          if (!entry || entry.sessionId !== sessionId) {
            return new Response(
              JSON.stringify({ error: "Unknown action ID." }),
              { status: 404, headers: { "Content-Type": "application/json" } },
            );
          }

          pendingActions.delete(actionId);

          return replayWithActionResult(
            sessionId,
            entry.message,
            entry.pageContext,
            actionId,
            ok,
            result,
            error,
          );
        }

        // --- Main chat ---
        const { message, sessionId, pageContext } = body;
        if (!message || typeof message !== "string") {
          return new Response(
            JSON.stringify({ error: "message is required." }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        const sid = sessionId || crypto.randomUUID();
        const ctx: PageContext = pageContext ?? {
          url: "",
          title: "",
          pathname: "",
          visibleText: "",
          sections: [],
          interactiveElements: [],
          forms: [],
          navigation: [],
          capturedAt: new Date().toISOString(),
        };

        const config = buildAgentConfig();
        const deps: AgentDependencies = {
          sessionRegistry,
          executeServerTool,
        };

        const orchestrator = new AgentOrchestrator(config, deps);

        try {
          const result = await orchestrator.processMessage(sid, message, ctx);

          // Store pending client-side actions so their results can be replayed.
          if (result.kind === "client_action") {
            pendingActions.set(result.action.id, {
              sessionId: sid,
              message,
              pageContext: ctx,
              toolId: result.action.id,
              toolName: result.action.name,
              toolArgs: result.action.args,
            });
          }

          // Store pending permission requests.
          if (result.kind === "permission_request") {
            pendingPermissions.set(result.request.id, {
              sessionId: sid,
              message,
              pageContext: ctx,
              toolName: result.request.action,
              resolved: false,
              approved: null,
            });
          }

          return new Response(
            JSON.stringify({
              sessionId: sid,
              kind: result.kind,
              turn: result.turn,
              messages: result.messages,
              ...(result.kind === "client_action" && { action: result.action }),
              ...(result.kind === "permission_request" && {
                permissionRequest: result.request,
                permissionRequestId: result.request.id,
              }),
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        } catch (err) {
          console.error("[agent/chat] orchestration error:", err);
          return new Response(
            JSON.stringify({
              error: err instanceof Error ? err.message : "An unexpected error occurred.",
              sessionId: sid,
            }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" },
            },
          );
        }
      },
    },
  },
});
