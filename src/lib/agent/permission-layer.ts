/**
 * OMNIEL Website Agent — permission-aware action execution layer.
 *
 * The agent operates autonomously for ordinary website interactions
 * (reading page content, navigating, scrolling, finding elements, clicking
 * ordinary controls, retrieving knowledge, answering questions, populating
 * form fields).
 *
 * It must obtain explicit visitor approval before:
 * - Submitting forms (which disclose personal information)
 * - Performing actions that create consequential external effects
 *
 * Never executes destructive or unauthorised actions.
 */

import type {
  PermissionConfig,
  PermissionRequest,
} from "./types";

export type { PermissionConfig, PermissionRequest };

/** Actions that always require explicit visitor approval. */
const CONSEQUENTIAL_ACTIONS = new Set([
  "submit_enquiry",
  "join_waitlist",
  "submit_form",
]);

/** Actions that are never permitted (hard denial). */
const DENIED_ACTIONS = new Set([
  "execute_javascript",
  "navigate_external",
  "delete_data",
  "send_email_directly",
]);

/**
 * The permission layer evaluates whether a proposed action may proceed,
 * requires approval, or is denied.
 */
export class PermissionLayer {
  private readonly config: PermissionConfig;
  private readonly pendingRequests: Map<string, PermissionRequest> = new Map();

  constructor(config: PermissionConfig) {
    this.config = config;
  }

  /**
   * Evaluate a proposed action. Returns one of:
   *  - "allowed" — the action may proceed autonomously
   *  - "requires_approval" — the visitor must explicitly approve first
   *  - "denied" — the action is never permitted
   */
  evaluate(action: string, context?: Record<string, unknown>): {
    decision: "allowed" | "requires_approval" | "denied";
    reason: string;
    request?: PermissionRequest;
  } {
    // Hard denial: never permitted.
    if (DENIED_ACTIONS.has(action) || this.config.denied.includes(action)) {
      return {
        decision: "denied",
        reason: `Action "${action}" is not permitted by policy.`,
      };
    }

    // Consequential actions require explicit approval.
    if (
      CONSEQUENTIAL_ACTIONS.has(action) ||
      this.config.requireApproval.includes(action) ||
      (this.config.formSubmissionRequiresApproval &&
        (action === "submit_form" || action === "submit_enquiry" || action === "join_waitlist"))
    ) {
      const request: PermissionRequest = {
        id: crypto.randomUUID(),
        action,
        description: this.describeAction(action, context),
        reason: this.describeReason(action),
        approved: false,
        denied: false,
      };
      this.pendingRequests.set(request.id, request);
      return {
        decision: "requires_approval",
        reason: `Visitor approval required before ${this.describeAction(action, context)}.`,
        request,
      };
    }

    return { decision: "allowed", reason: "Autonomous action permitted." };
  }

  /** Record a visitor's approval for a pending request. */
  approve(requestId: string): boolean {
    const request = this.pendingRequests.get(requestId);
    if (!request) return false;
    if (request.denied || request.approved) return false;
    request.approved = true;
    return true;
  }

  /** Record a visitor's denial for a pending request. */
  deny(requestId: string): boolean {
    const request = this.pendingRequests.get(requestId);
    if (!request) return false;
    if (request.approved) return false;
    request.denied = true;
    return true;
  }

  /** Get a pending request by ID. */
  getRequest(requestId: string): PermissionRequest | undefined {
    return this.pendingRequests.get(requestId);
  }

  /** Clear a resolved request from the pending map. */
  resolve(requestId: string): boolean {
    return this.pendingRequests.delete(requestId);
  }

  /** All pending (unresolved) requests. */
  pending(): PermissionRequest[] {
    return Array.from(this.pendingRequests.values()).filter(
      (r) => !r.approved && !r.denied,
    );
  }

  /** All requests (including resolved). */
  allRequests(): PermissionRequest[] {
    return Array.from(this.pendingRequests.values());
  }

  private describeAction(action: string, context?: Record<string, unknown>): string {
    const descriptions: Record<string, string> = {
      submit_enquiry: "submit an enquiry to OMNIEL",
      submit_form: "submit a website form",
      join_waitlist: "join the NOVA waitlist",
    };
    return descriptions[action] ?? `perform ${action}`;
  }

  private describeReason(action: string): string {
    const reasons: Record<string, string> = {
      submit_enquiry:
        "This will send your name, email, and message to OMNIEL by email. I won't send it until you say yes.",
      submit_form:
        "This will submit your information through the website form. I won't submit it until you confirm.",
      join_waitlist:
        "This will add you to the NOVA waitlist and send a confirmation email. I won't sign you up until you say yes.",
    };
    return reasons[action] ?? "This action has external effects and requires your explicit approval.";
  }
}

/** Default permission configuration. */
export const DEFAULT_PERMISSION_CONFIG: PermissionConfig = {
  requireApproval: ["submit_enquiry", "submit_form", "join_waitlist"],
  denied: ["execute_javascript", "navigate_external", "delete_data", "send_email_directly"],
  formSubmissionRequiresApproval: true,
};

/** Create a permission request message for the visitor. */
export function permissionRequestMessage(request: PermissionRequest): string {
  return `I'd like to ${request.description}.\n\n${request.reason}\n\nShall I go ahead?`;
}
