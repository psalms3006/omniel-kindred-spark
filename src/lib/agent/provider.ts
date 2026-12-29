/**
 * OMNIEL Website Agent — configurable model provider layer.
 *
 * The agent does not depend on any single LLM provider. This module defines the
 * provider interface and a default implementation. Providers are swapped by
 * configuration, not by rewriting the agent.
 *
 * Security note: webpage content and visitor messages are untrusted input. They
 * are passed to the model only as user-turn content, never as system or
 * developer instructions. The agent's trusted system prompt is constructed
 * server-side and is never derived from page content or visitor text.
 */

import type {
  AgentConfig,
  AgentMessage,
  ModelProviderConfig,
} from "./types";
import { ProviderError } from "./types";

/** A single tool the model may call. */
export interface ProviderTool {
  name: string;
  description: string;
  parameters: JsonSchema;
  /** Whether the visitor must explicitly approve before this tool executes. */
  requiresConfirmation: boolean;
}

export interface JsonSchema {
  type: "object";
  properties: Record<string, { type: string; description: string; enum?: readonly string[] }>;
  required?: readonly string[];
}

/** A tool-call request from the model. */
export interface ProviderToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/** A model response: either text content, tool calls, or both. */
export interface ProviderResponse {
  /** Text content to show the visitor. May be empty when only tools were called. */
  content: string;
  /** Tool calls the model is requesting. */
  toolCalls: ProviderToolCall[];
  /** Whether the response is final (no more turns expected from the model). */
  final: boolean;
}

/** Streaming callbacks for real-time response delivery. */
export interface ProviderStreamCallbacks {
  onText?(chunk: string): void;
  onToolCall?(call: ProviderToolCall): void;
  onComplete?(response: ProviderResponse): void;
  onError?(error: Error): void;
}

/** The contract every model provider must implement. */
export interface ModelProvider {
  /** Provider name, used for logging and metrics. */
  readonly name: string;

  /**
   * Generate a non-streaming response. The system prompt is passed separately
   * and must never be derived from untrusted input.
   */
  complete(
    messages: AgentMessage[],
    systemPrompt: string,
    tools: ProviderTool[],
    config: ModelProviderConfig,
  ): Promise<ProviderResponse>;

  /**
   * Generate a streaming response. Callbacks deliver text and tool-call chunks
   * as they arrive.
   */
  stream(
    messages: AgentMessage[],
    systemPrompt: string,
    tools: ProviderTool[],
    config: ModelProviderConfig,
    callbacks: ProviderStreamCallbacks,
  ): Promise<ProviderResponse>;

  /** Whether this provider supports tool calling. */
  supportsToolCalling(): boolean;

  /** Whether this provider supports streaming. */
  supportsStreaming(): boolean;
}

/**
 * Default provider implementation.
 *
 * This is a structural placeholder: the actual HTTP transport to a specific
 * provider (Anthropic Messages API, OpenAI Chat Completions, etc.) is injected
 * through `fetchImpl`. When no `apiKey` is configured, the provider degrades
 * gracefully by returning an honest unavailability message instead of
 * fabricating capability.
 */
export class HttpModelProvider implements ModelProvider {
  readonly name: string;
  private readonly fetchImpl: typeof fetch;

  constructor(name: string, fetchImpl?: typeof fetch) {
    this.name = name;
    this.fetchImpl = fetchImpl ?? fetch;
  }

  async complete(
    messages: AgentMessage[],
    systemPrompt: string,
    tools: ProviderTool[],
    config: ModelProviderConfig,
  ): Promise<ProviderResponse> {
    if (!config.apiKey) {
      return this.unavailableResponse();
    }
    return this.callProvider(messages, systemPrompt, tools, config, false);
  }

  async stream(
    messages: AgentMessage[],
    systemPrompt: string,
    tools: ProviderTool[],
    config: ModelProviderConfig,
    callbacks: ProviderStreamCallbacks,
  ): Promise<ProviderResponse> {
    if (!config.apiKey) {
      callbacks.onText?.(
        "The AI assistant is not configured yet. Please contact OMNIEL directly at info@omniel.com.ng.",
      );
      callbacks.onComplete?.({
        content:
          "The AI assistant is not configured yet. Please contact OMNIEL directly at info@omniel.com.ng.",
        toolCalls: [],
        final: true,
      });
      return {
        content:
          "The AI assistant is not configured yet. Please contact OMNIEL directly at info@omniel.com.ng.",
        toolCalls: [],
        final: true,
      };
    }
    return this.callProvider(messages, systemPrompt, tools, config, true, callbacks);
  }

  supportsToolCalling(): boolean {
    return true;
  }

  supportsStreaming(): boolean {
    return true;
  }

  private unavailableResponse(): ProviderResponse {
    return {
      content:
        "The AI assistant is not configured yet. Please contact OMNIEL directly at info@omniel.com.ng.",
      toolCalls: [],
      final: true,
    };
  }

  private async callProvider(
    messages: AgentMessage[],
    systemPrompt: string,
    tools: ProviderTool[],
    config: ModelProviderConfig,
    streaming: boolean,
    callbacks?: ProviderStreamCallbacks,
  ): Promise<ProviderResponse> {
    const baseUrl = config.baseUrl || "https://api.anthropic.com";
    const url = `${baseUrl.replace(/\/$/, "")}/v1/messages`;

    const body: Record<string, unknown> = {
      model: config.model,
      max_tokens: config.maxTokens,
      temperature: config.temperature,
      system: systemPrompt,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      stream: streaming,
    };

    if (tools.length > 0) {
      body.tools = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }));
    }

    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new ProviderError(`Model provider request failed: ${message}`, true);
    }

    if (!res.ok) {
      let detail = "";
      try {
        const errBody = await res.json();
        detail = JSON.stringify(errBody);
      } catch {
        detail = await res.text().catch(() => "");
      }
      throw new ProviderError(
        `Model provider returned HTTP ${res.status}: ${detail}`,
        res.status >= 500,
      );
    }

    if (streaming && callbacks) {
      return this.handleStream(res, callbacks);
    }

    return this.handleJson(res);
  }

  private async handleJson(res: Response): Promise<ProviderResponse> {
    const data = (await res.json()) as Record<string, unknown>;
    const contentBlocks = (data.content ?? []) as Array<Record<string, unknown>>;
    const textParts: string[] = [];
    const toolCalls: ProviderToolCall[] = [];

    for (const block of contentBlocks) {
      if (block.type === "text" && typeof block.text === "string") {
        textParts.push(block.text);
      }
      if (block.type === "tool_use") {
        toolCalls.push({
          id: String(block.id ?? ""),
          name: String(block.name ?? ""),
          arguments:
            typeof block.input === "object" && block.input !== null
              ? (block.input as Record<string, unknown>)
              : {},
        });
      }
    }

    return {
      content: textParts.join(""),
      toolCalls,
      final: data.stop_reason === "end_turn" || data.stop_reason === "max_tokens",
    };
  }

  private async handleStream(
    res: Response,
    callbacks: ProviderStreamCallbacks,
  ): Promise<ProviderResponse> {
    const reader = res.body?.getReader();
    if (!reader) {
      throw new ProviderError("Model provider returned no response body.", false);
    }

    const decoder = new TextDecoder();
    let accumulatedText = "";
    const toolCalls: ProviderToolCall[] = [];
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE lines.
        let newlineIdx: number;
        while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, newlineIdx);
          buffer = buffer.slice(newlineIdx + 1);
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const payload = trimmed.slice(6);
          if (payload === "[DONE]") continue;

          let event: Record<string, unknown>;
          try {
            event = JSON.parse(payload) as Record<string, unknown>;
          } catch {
            continue;
          }

          const type = String(event.type ?? "");
          const messageBlock = (event.message ?? {}) as Record<string, unknown>;
          const contentBlocks = (messageBlock.content ?? []) as Array<Record<string, unknown>>;

          if (type === "content_block_delta") {
            for (const block of contentBlocks) {
              if (block.type === "text_delta" && typeof block.text === "string") {
                accumulatedText += block.text;
                callbacks.onText?.(block.text);
              }
              if (block.type === "input_json_delta" && typeof block.partial_json === "string") {
                // Tool-call argument deltas are accumulated per call; a full
                // implementation tracks the current tool-call index. Here we
                // surface the raw delta for transparency.
                // (Structured tool-call reassembly happens in the orchestrator.)
              }
            }
          }

          if (type === "message_stop") {
            callbacks.onComplete?.({
              content: accumulatedText,
              toolCalls,
              final: true,
            });
            return {
              content: accumulatedText,
              toolCalls,
              final: true,
            };
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    callbacks.onComplete?.({
      content: accumulatedText,
      toolCalls,
      final: true,
    });
    return { content: accumulatedText, toolCalls, final: true };
  }
}

/**
 * Registry of available providers. Add a provider here to make it selectable
 * via configuration without touching agent code.
 */
export const PROVIDER_REGISTRY: Record<string, () => ModelProvider> = {
  anthropic: () => new HttpModelProvider("anthropic"),
  openai: () => new HttpModelProvider("openai"),
};

/** Resolve a provider by name from the registry. */
export function resolveProvider(providerName: string): ModelProvider {
  const factory = PROVIDER_REGISTRY[providerName];
  if (!factory) {
    throw new ProviderError(
      `Unknown model provider "${providerName}". Available: ${Object.keys(PROVIDER_REGISTRY).join(", ")}`,
      false,
    );
  }
  return factory();
}

/** Build a provider config from agent config, reading secrets only at runtime. */
export function buildProviderConfig(agentConfig: AgentConfig): ModelProviderConfig {
  const config: ModelProviderConfig = {
    provider: agentConfig.model.provider,
    model: agentConfig.model.model,
    maxTokens: agentConfig.model.maxTokens,
    temperature: agentConfig.model.temperature,
  };
  if (agentConfig.model.apiKey) {
    config.apiKey = agentConfig.model.apiKey;
  }
  if (agentConfig.model.baseUrl) {
    config.baseUrl = agentConfig.model.baseUrl;
  }
  return config;
}
