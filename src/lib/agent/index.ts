/**
 * OMNIEL Website Agent — public API.
 *
 * Re-exports the agent's public surface. Components and routes import from
 * here rather than from individual modules, keeping the import graph stable
 * as the internal structure evolves.
 */

export type {
  AgentMessage,
  AgentMessageRole,
  AgentTurnResult,
  AgentActionRecord,
  PermissionRequest,
  IntentResult,
  IntentCategory,
  PageContext,
  KnowledgeChunk,
  CollectedField,
  FormWorkflowState,
  PersistentMemoryEntry,
  AgentConfig,
  AgentError,
  PermissionDeniedError,
} from "./types";

export {
  AgentOrchestrator,
  type AgentDependencies,
  type AgentTool,
  type AgentToolCall,
  type ProcessResult,
} from "./orchestrator";

export {
  SessionRegistry,
  SessionMemory,
  makeMessage,
  DEFAULT_SESSION_CONFIG,
} from "./session-memory";

export { classifyIntent, isLikelyFollowUp } from "./intent";

export { retrieveKnowledge, readKnowledgeSection, loadedChunkCount, __resetKnowledgeBaseCache } from "./knowledge-base";

export { extractPageContext, comparePageContext, detectNavigation, summarizePageContext } from "./page-context";

export {
  DEFAULT_PERMISSION_CONFIG,
  type PermissionConfig,
  type PermissionRequest as PermissionRequestType,
} from "./permission-layer";

export { PermissionLayer, permissionRequestMessage } from "./permission-layer";

export {
  KNOWN_FORMS,
  WAITLIST_FORM,
  createFormWorkflow,
  collectField,
  getNextMissingField,
  isComplete,
  buildSummary,
  isValidEmail,
  validateField,
  buildSubmissionPayload,
  markReviewed,
  markConfirmed,
  markSubmitted,
  isSubmitted,
  promptForMissingField,
} from "./form-workflow";

export {
  resolveProvider,
  buildProviderConfig,
  type ModelProvider,
  type ProviderTool,
  type ProviderResponse,
  type ProviderStreamCallbacks,
  type JsonSchema,
  PROVIDER_REGISTRY,
} from "./provider";
