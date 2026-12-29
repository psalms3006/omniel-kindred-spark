/**
 * OMNIEL Website Agent — shared types.
 *
 * These types describe the contract between the agent's logical components:
 * orchestration, intent recognition, knowledge retrieval, page context,
 * form workflow, session memory, permission layer, and the model provider.
 * They are implementation-agnostic: no component depends on a specific LLM
 * provider, UI framework, or browser automation library.
 */

export type AgentMessageRole = "user" | "assistant" | "system" | "tool";

export interface AgentMessage {
  id: string;
  role: AgentMessageRole;
  content: string;
  /** ISO-8601 timestamp when the message was created. */
  createdAt: string;
  /** Optional tool-call identifier when role is "assistant" and a tool was requested. */
  toolCallId?: string;
  /** Optional tool name when role is "assistant". */
  toolName?: string;
  /** Optional tool result when role is "tool". */
  toolResult?: unknown;
}

/** The outcome of a single agent turn. */
export interface AgentTurnResult {
  /** The assistant's response content to show the visitor. */
  response: string;
  /** Whether the agent is waiting for visitor input (e.g. confirmation). */
  awaitingVisitorInput: boolean;
  /** Any actions the agent took during this turn, for UI indicators. */
  actionsTaken: AgentActionRecord[];
  /** Whether the turn ended in an error that was honestly reported. */
  hadError: boolean;
}

/** A record of an action the agent attempted or performed. */
export interface AgentActionRecord {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  error: string | undefined;
}

/** A permission request the agent must resolve before acting. */
export interface PermissionRequest {
  id: string;
  action: string;
  description: string;
  /** Human-readable explanation of why approval is needed. */
  reason: string;
  /** Whether the visitor has already granted approval for this request. */
  approved: boolean;
  /** Whether the request has been denied. */
  denied: boolean;
}

/** The result of intent recognition. */
export interface IntentResult {
  /** High-level intent category. */
  intent: IntentCategory;
  /** Confidence score from 0 to 1. */
  confidence: number;
  /** Extracted entities relevant to the intent. */
  entities: Record<string, unknown>;
  /** Whether the intent is ambiguous and needs clarification. */
  ambiguous: boolean;
  /** Suggested clarification question when ambiguous. */
  clarificationQuestion?: string | undefined;
}

export type IntentCategory =
  | "general_inquiry"
  | "product_question"
  | "service_inquiry"
  | "partnership_request"
  | "sponsorship_request"
  | "waitlist_registration"
  | "website_navigation"
  | "page_explanation"
  | "technical_question"
  | "follow_up"
  | "human_assistance"
  | "unknown";

/** A slice of current page context extracted from the DOM/accessibility tree. */
export interface PageContext {
  url: string;
  title: string;
  pathname: string;
  /** Meta description, if present. */
  metaDescription?: string;
  /** Main heading (h1), if present. */
  mainHeading?: string;
  /** Visible text content, truncated to a sensible limit. */
  visibleText: string;
  /** Section headings and their text. */
  sections: Array<{ heading: string; level: number; text?: string }>;
  /** Interactive elements: buttons and links with accessible names. */
  interactiveElements: Array<{
    type: "button" | "link" | "input" | "select" | "textarea";
    accessibleName?: string;
    id?: string;
    href?: string;
    value?: string;
  }>;
  /** Forms detected on the page. */
  forms: Array<{
    id?: string;
    name?: string;
    action?: string;
    method?: string;
    fields: Array<{
      name: string;
      type: string;
      required: boolean;
      label?: string;
      placeholder?: string;
    }>;
  }>;
  /** Navigation links. */
  navigation: Array<{ label: string; href: string }>;
  /** ISO-8601 timestamp when context was captured. */
  capturedAt: string;
}

/** Configuration for the knowledge base retrieval component. */
export interface KnowledgeBaseConfig {
  /** Path to the knowledge base markdown file (served at runtime). */
  kbPath: string;
  /** Maximum number of chunks to retrieve per query. */
  maxChunks: number;
  /** Maximum characters per chunk. */
  maxChunkChars: number;
}

/** Configuration for session memory. */
export interface SessionMemoryConfig {
  /** Maximum number of messages to retain in session memory. */
  maxMessages: number;
  /** Session idle timeout in milliseconds. */
  idleTimeoutMs: number;
}

/** Configuration for the permission layer. */
export interface PermissionConfig {
  /** Actions that always require explicit visitor approval before execution. */
  requireApproval: string[];
  /** Actions that are never permitted (hard denial). */
  denied: string[];
  /** Whether form submission requires approval. */
  formSubmissionRequiresApproval: boolean;
}

/** Configuration for the model provider. */
export interface ModelProviderConfig {
  /** Provider name (e.g. "anthropic", "openai", "vapi"). */
  provider: string;
  /** Model identifier. */
  model: string;
  /** API key — never hardcoded, provided at runtime via environment. */
  apiKey?: string;
  /** Base URL for the provider API. */
  baseUrl?: string;
  /** Maximum tokens for completion. */
  maxTokens: number;
  /** Temperature for sampling. */
  temperature: number;
}

/** The full agent configuration, assembled at startup. */
export interface AgentConfig {
  knowledgeBase: KnowledgeBaseConfig;
  sessionMemory: SessionMemoryConfig;
  permission: PermissionConfig;
  model: ModelProviderConfig;
  /** Site origin, used to build absolute URLs. */
  siteUrl: string;
  /** Contact email for human handoff. */
  contactEmail: string;
}

/** A knowledge-base chunk with relevance metadata. */
export interface KnowledgeChunk {
  content: string;
  source: string;
  relevanceScore: number;
}

/** A form field value collected during a conversation. */
export interface CollectedField {
  name: string;
  value: string;
  /** Whether the visitor explicitly provided this (vs. inferred). */
  explicitlyProvided: boolean;
  /** ISO-8601 timestamp when collected. */
  collectedAt: string;
}

/** State of an in-progress form completion workflow. */
export interface FormWorkflowState {
  formId: string;
  /** Fields already collected during this conversation. */
  collected: CollectedField[];
  /** Fields still required but not yet collected. */
  missing: string[];
  /** Whether the visitor has reviewed the collected data. */
  reviewed: boolean;
  /** Whether the visitor has explicitly confirmed submission. */
  confirmed: boolean;
  /** Whether submission has been attempted. */
  submitted: boolean;
  /** Submission result, if attempted. */
  submissionResult?: { ok: boolean; error?: string; reference?: string };
}

/** Persistent memory entry for a visitor. */
export interface PersistentMemoryEntry {
  key: string;
  value: unknown;
  /** ISO-8601 timestamp when written. */
  writtenAt: string;
  /** Visitor consent given for this entry. */
  consented: boolean;
  /** ISO-8601 expiry, after which the entry should be purged. */
  expiresAt?: string;
}

/** Errors the agent can produce, always honestly reported to the visitor. */
export class AgentError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable: boolean = false,
  ) {
    super(message);
    this.name = "AgentError";
  }
}

/** Error raised when an action is denied by the permission layer. */
export class PermissionDeniedError extends AgentError {
  constructor(action: string, reason: string) {
    super(`Action "${action}" is not permitted: ${reason}`, "PERMISSION_DENIED", false);
  }
}

/** Error raised when the model provider is unavailable or misconfigured. */
export class ProviderError extends AgentError {
  constructor(message: string, retryable = false) {
    super(message, "PROVIDER_ERROR", retryable);
  }
}

/** Error raised when knowledge base retrieval fails. */
export class KnowledgeBaseError extends AgentError {
  constructor(message: string, retryable = false) {
    super(message, "KNOWLEDGE_BASE_ERROR", retryable);
  }
}
