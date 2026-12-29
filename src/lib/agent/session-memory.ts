/**
 * OMNIEL Website Agent — session memory.
 *
 * Retains conversational context throughout a visitor's current session:
 * previously supplied information, visitor intentions, current workflow,
 * form completion progress, relevant page context, and previous Q&A.
 *
 * Session memory is scoped to a single session (identified by a session ID).
 * It is not persistent across visits — that is handled by the optional
 * persistent memory layer with explicit consent.
 */

import type {
  AgentMessage,
  AgentMessageRole,
  SessionMemoryConfig,
} from "../agent/types";

/** An in-memory session store. Each session holds its own message history
 *  and derived context. Sessions are isolated from one another. */
export class SessionMemory {
  private readonly config: SessionMemoryConfig;
  private readonly messages: AgentMessage[] = [];
  private readonly context: Map<string, unknown> = new Map();
  private lastActivity: number;

  constructor(config: SessionMemoryConfig) {
    this.config = config;
    this.lastActivity = Date.now();
  }

  /** The session's message history, newest last. */
  get history(): readonly AgentMessage[] {
    return this.messages;
  }

  /** Add a message to the session, enforcing the max-messages cap. */
  add(message: AgentMessage): void {
    this.messages.push(message);
    this.trim();
    this.lastActivity = Date.now();
  }

  /** Replace the entire message history (used when context is reset). */
  setHistory(messages: AgentMessage[]): void {
    this.messages.length = 0;
    this.messages.push(...messages);
    this.trim();
    this.lastActivity = Date.now();
  }

  /** Get a value from session context by key. */
  get<T = unknown>(key: string): T | undefined {
    return this.context.get(key) as T | undefined;
  }

  /** Set a value in session context. */
  set<T = unknown>(key: string, value: T): void {
    this.context.set(key, value);
    this.lastActivity = Date.now();
  }

  /** Remove a key from session context. */
  delete(key: string): boolean {
    const result = this.context.delete(key);
    if (result) this.lastActivity = Date.now();
    return result;
  }

  /** All context keys currently stored. */
  keys(): string[] {
    return Array.from(this.context.keys());
  }

  /** Clear all context (but not message history). */
  clearContext(): void {
    this.context.clear();
    this.lastActivity = Date.now();
  }

  /** Clear everything — messages and context. */
  clear(): void {
    this.messages.length = 0;
    this.context.clear();
    this.lastActivity = Date.now();
  }

  /** Whether the session has been idle longer than the configured timeout. */
  isIdle(): boolean {
    return Date.now() - this.lastActivity > this.config.idleTimeoutMs;
  }

  /** Number of messages currently stored. */
  size(): number {
    return this.messages.length;
  }

  /** Messages within the max-messages window, suitable for sending to the model. */
  recentMessages(limit?: number): AgentMessage[] {
    const n = limit ?? this.config.maxMessages;
    return this.messages.slice(-n);
  }

  /** Whether the session contains any messages. */
  isEmpty(): boolean {
    return this.messages.length === 0;
  }

  private trim(): void {
    const max = this.config.maxMessages;
    if (this.messages.length > max) {
      this.messages.splice(0, this.messages.length - max);
    }
  }
}

/** A session registry that creates and tracks sessions by ID. */
export class SessionRegistry {
  private readonly config: SessionMemoryConfig;
  private readonly sessions: Map<string, SessionMemory> = new Map();

  constructor(config: SessionMemoryConfig) {
    this.config = config;
  }

  /** Get an existing session or create a new one. */
  getOrCreate(sessionId: string): SessionMemory {
    let session = this.sessions.get(sessionId);
    if (!session) {
      session = new SessionMemory(this.config);
      this.sessions.set(sessionId, session);
    }
    return session;
  }

  /** Get a session without creating it. */
  get(sessionId: string): SessionMemory | undefined {
    return this.sessions.get(sessionId);
  }

  /** Destroy a session and all its data. */
  destroy(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.clear();
      this.sessions.delete(sessionId);
      return true;
    }
    return false;
  }

  /** All active session IDs. */
  sessionIds(): string[] {
    return Array.from(this.sessions.keys());
  }

  /** Destroy all idle sessions. */
  gc(): number {
    let collected = 0;
    for (const [id, session] of this.sessions) {
      if (session.isIdle()) {
        session.clear();
        this.sessions.delete(id);
        collected += 1;
      }
    }
    return collected;
  }

  /** Total number of active sessions. */
  size(): number {
    return this.sessions.size;
  }
}

/** Create a standard agent message. */
export function makeMessage(
  role: AgentMessageRole,
  content: string,
  opts?: {
    id?: string;
    createdAt?: string;
    toolCallId?: string;
    toolName?: string;
    toolResult?: unknown;
  },
): AgentMessage {
  return {
    id: opts?.id ?? crypto.randomUUID(),
    role,
    content,
    createdAt: opts?.createdAt ?? new Date().toISOString(),
    ...(opts?.toolCallId !== undefined && { toolCallId: opts.toolCallId }),
    ...(opts?.toolName !== undefined && { toolName: opts.toolName }),
    ...(opts?.toolResult !== undefined && { toolResult: opts.toolResult }),
  };
}

/** Default session memory configuration. */
export const DEFAULT_SESSION_CONFIG: SessionMemoryConfig = {
  maxMessages: 50,
  idleTimeoutMs: 30 * 60 * 1000, // 30 minutes
};
