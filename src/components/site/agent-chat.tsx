/**
 * OMNIEL Website Agent — conversational chat interface.
 *
 * A floating, responsive chat widget that lets visitors interact with the
 * OMNIEL website agent. It sends messages to /api/agent/chat, renders
 * streaming responses, handles client-side actions (navigation, form filling),
 * and manages permission requests for consequential actions.
 *
 * The widget is mounted once in the root layout and appears on every page.
 * Page context is extracted automatically via usePageContext and sent with
 * every message so the agent understands what the visitor is viewing.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  extractPageContext,
  summarizePageContext,
  type PageContext,
} from "@/lib/agent";
import { usePageContext } from "@/hooks/use-page-context";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { toast } from "sonner";

type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  createdAt: string;
  toolName?: string;
  toolCallId?: string;
  toolResult?: unknown;
};

type ActionState = "idle" | "executing" | "completed" | "failed";

type PendingAction = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  state: ActionState;
};

type PermissionRequestUI = {
  id: string;
  action: string;
  description: string;
  reason: string;
};

export function AgentChat() {
  const router = useRouter();
  const { context: pageContext, navigated } = usePageContext();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string>("");
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [permissionRequests, setPermissionRequests] = useState<PermissionRequestUI[]>([]);
  const [isTyping, setIsTyping] = useState(false);

  // Initialize a client-only session ID after hydration so SSR and client match.
  useEffect(() => {
    setSessionId((prev) => prev || crypto.randomUUID());
  }, []);

  // Welcome message on first load.
  useEffect(() => {
    if (messages.length === 0) {
      const welcome: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          "Hello! I'm OMNIEL's website assistant. I can help you explore the site, " +
          "explain pages, find products, fill out enquiry forms, or join the NOVA waitlist. " +
          "What would you like to do?",
        createdAt: new Date().toISOString(),
      };
      setMessages([welcome]);
    }
  }, [messages.length]);

  // Announce navigation to screen readers.
  useEffect(() => {
    if (navigated && pageContext) {
      toast(`Page changed: ${pageContext.title || pageContext.pathname}`);
    }
  }, [navigated, pageContext]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isSending, pendingActions, permissionRequests]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isSending) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    inputRef.current?.focus();

    await processVisitorMessage(text, userMessage.id);
  };

  const processVisitorMessage = async (text: string, userMsgId: string) => {
    setIsSending(true);

    const ctx: PageContext =
      pageContext ?? {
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

    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          sessionId,
          pageContext: ctx,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed." }));
        throw new Error(err.error || "Request failed.");
      }

      const data = await res.json();

      if (data.sessionId) setSessionId(data.sessionId);

      // Add assistant messages from the server's message history.
      if (data.messages && Array.isArray(data.messages)) {
        const assistantMsgs = data.messages.filter(
          (m: ChatMessage) => m.role === "assistant" || m.role === "tool",
        );
        // Only add new messages (after our user message).
        const newMsgs = assistantMsgs.filter(
          (m: ChatMessage) => m.id !== userMsgId,
        );
        setMessages((prev) => [...prev, ...newMsgs]);
      }

      // Handle client-side action — execute in the browser.
      if (data.kind === "client_action" && data.action) {
        await handleClientAction(data.action);
      }

      // Handle permission request.
      if (data.kind === "permission_request" && data.permissionRequest) {
        setPermissionRequests((prev) => [
          ...prev,
          {
            id: data.permissionRequestId,
            action: data.permissionRequest.action,
            description: data.permissionRequest.description,
            reason: data.permissionRequest.reason,
          },
        ]);
      }

      // Add a turn response message if there's content not already in history.
      if (data.turn?.response && data.turn.response.trim()) {
        const alreadyHasResponse = messages.some(
          (m) => m.role === "assistant" && m.content === data.turn.response,
        );
        if (!alreadyHasResponse) {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              content: data.turn.response,
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error.";
      toast.error(message);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `I'm sorry, I ran into an issue: ${message}. Please try again or contact OMNIEL directly at info@omniel.com.ng.`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  /** Execute a client-side action returned by the agent. */
  const handleClientAction = async (action: {
    id: string;
    name: string;
    args: Record<string, unknown>;
  }): Promise<void> => {
    setPendingActions((prev) => [
      ...prev,
      { id: action.id, name: action.name, args: action.args, state: "executing" },
    ]);

    try {
      const result = await executeBrowserAction(action.name, action.args);

      setPendingActions((prev) =>
        prev.map((p) =>
          p.id === action.id
            ? { ...p, state: result.ok ? "completed" : "failed" }
            : p,
        ),
      );

      // Send the result back to the server so the agent can continue.
      if (result.ok) {
        await sendActionResult(action.id, true, result.result);
      } else {
        await sendActionResult(action.id, false, undefined, result.error);
      }
    } catch (err) {
      setPendingActions((prev) =>
        prev.map((p) =>
          p.id === action.id ? { ...p, state: "failed" } : p,
        ),
      );
      await sendActionResult(action.id, false, undefined, String(err));
    }
  };

  /** Execute a browser action (navigation, form filling, etc.). */
  const executeBrowserAction = async (
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ ok: boolean; result?: unknown; error?: string }> => {
    try {
      switch (name) {
        case "navigate_to_page": {
          const page = String(args["page"]);
          await router.navigate({ to: page as "/" | "/about" | "/products" | "/nova" | "/contact" | "/research" | "/technology" | "/privacy" });
          return { ok: true, result: { page, path: String(args["page"]) } };
        }
        case "navigate_to_section": {
          const section = String(args["section"]);
          const el = document.getElementById(section);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            return { ok: true, result: { section, found: true } };
          }
          return { ok: false, error: `Section "${section}" not found.` };
        }
        case "open_product": {
          const slug = String(args["slug"]);
          const path = slug === "nova" ? "/nova" : `/products/${slug}`;
          await router.navigate({ to: path as "/" | "/nova" });
          return { ok: true, result: { slug, path } };
        }
        case "open_form": {
          const formId = String(args["formId"]);
          const el = document.getElementById(formId);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            return { ok: true, result: { formId, found: true } };
          }
          return { ok: false, error: `Form "${formId}" not found.` };
        }
        case "fill_form": {
          const formId = String(args["formId"]);
          const fields = args["fields"] as Record<string, string> | undefined;
          const root = document.getElementById(formId);
          if (!root) {
            return { ok: false, error: `Form "${formId}" is not open.` };
          }
          const filled: string[] = [];
          if (fields) {
            for (const [key, value] of Object.entries(fields)) {
              const el = root.querySelector(`[data-field="${key}"]`) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
              if (el) {
                el.value = String(value);
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
                filled.push(key);
              }
            }
          }
          return { ok: true, result: { formId, filled } };
        }
        default:
          return { ok: false, error: `Unknown client action: ${name}` };
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  };

  /** Send an action result back to the server. */
  const sendActionResult = async (
    actionId: string,
    ok: boolean,
    result?: unknown,
    error?: string,
  ): Promise<void> => {
    try {
      await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          actionResult: { actionId, ok, result, error },
        }),
      });
    } catch {
      // Non-fatal — the action already happened. The agent will continue
      // on the next message.
    }
  };

  /** Respond to a permission request. */
  const handlePermission = async (requestId: string, approved: boolean) => {
    try {
      await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permissionRequestId: requestId,
          approved,
        }),
      });
    } catch {
      toast.error("Could not record your decision. Please try again.");
      return;
    }

    setPermissionRequests((prev) => prev.filter((p) => p.id !== requestId));

    if (approved) {
      toast("Permission granted. Please resend your request.");
    } else {
      toast("Permission denied. I will not proceed with that action.");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(e as unknown as React.FormEvent);
    }
  };

  const renderMessage = (m: ChatMessage) => {
    const isUser = m.role === "user";
    const isAssistant = m.role === "assistant";

    return (
      <div
        key={m.id}
        className={cn(
          "flex flex-col gap-1",
          isUser ? "justify-end" : "justify-start",
        )}
      >
        <div
          className={cn(
            "max-w-[85%] px-4 py-2 rounded-2xl text-sm leading-relaxed",
            isUser
              ? "bg-primary text-primary-foreground rounded-br-none self-end md:rounded-tl-none"
              : "bg-surface text-foreground rounded-bl-none self-start md:rounded-tr-none",
          )}
        >
          {m.content}
        </div>
        <div className="text-[10px] text-muted-foreground">
          {isUser ? "You" : "OMNIEL"} ·{" "}
          {new Date(m.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed bottom-6 left-6 z-[60] flex flex-col w-full sm:w-[420px] sm:bottom-8 sm:left-auto sm:right-6">
      <Sonner />

      {/* Permission requests banner */}
      {permissionRequests.length > 0 && (
        <div className="mb-2 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          <p className="font-medium mb-2">Action needs your approval</p>
          {permissionRequests.map((req) => (
            <div key={req.id} className="mb-3">
              <p className="mb-1">{req.description}</p>
              <p className="text-xs mb-3 text-amber-700">{req.reason}</p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => handlePermission(req.id, true)}
                  className="bg-amber-600 text-white hover:bg-amber-700"
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handlePermission(req.id, false)}
                >
                  Deny
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Chat panel */}
      <div className="flex flex-col h-[500px] w-full rounded-2xl border border-hairline bg-surface shadow-xl overflow-hidden">
        <div className="bg-surface-strong px-4 py-3 border-b border-hairline flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-primary" />
            <span className="text-sm font-semibold text-foreground">OMNIEL Assistant</span>
          </div>
          <span className="text-xs text-muted-foreground">
            {pageContext ? pageContext.title : "Loading page context…"}
          </span>
        </div>

        <ScrollArea className="flex-1 p-4 overflow-y-auto">
          <div className="flex flex-col gap-4">
            {messages.map((m) => renderMessage(m))}

            {pendingActions.length > 0 && (
              <div className="flex items-center gap-3 p-3 bg-surface-strong rounded-xl border border-hairline">
                <span className="text-xs text-muted-foreground">
                  {pendingActions
                    .map((a) => `Executing ${a.name}…`)
                    .join(", ")}
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input area */}
        <form onSubmit={sendMessage} className="p-4 border-t border-hairline bg-surface">
          <div className="flex gap-2">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask me about OMNIEL, or say 'take me to the contact page'…"
              rows={1}
              className="flex-1 resize-none text-sm border-b border-hairline focus-visible:border-b-accent/60"
              disabled={isSending}
            />
            <Button
              type="submit"
              disabled={isSending || !input.trim()}
              className="rounded-full px-5"
            >
              {isSending ? "Sending…" : "Send"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            I can help you navigate the site, explain pages, fill forms, or
            answer questions about OMNIEL.
          </p>
        </form>
      </div>
    </div>
  );
}

export default AgentChat;
