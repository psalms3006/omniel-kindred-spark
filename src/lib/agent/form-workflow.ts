/**
 * OMNIEL Website Agent — intelligent form completion.
 *
 * Manages the full form completion workflow conversationally:
 * 1. Identify the appropriate form from visitor intent
 * 2. Navigate to the form if necessary
 * 3. Collect missing information conversationally
 * 4. Reuse information already supplied during the conversation
 * 5. Populate the appropriate fields
 * 6. Validate the information
 * 7. Show the visitor a summary of the information entered
 * 8. Obtain explicit visitor confirmation before submitting
 * 9. Submit using the existing supported submission mechanism
 * 10. Verify the actual submission result
 *
 * Safeguards:
 * - Never invent visitor information
 * - Never silently submit forms
 * - Never claim successful submission without verification
 * - Prevent accidental duplicate submissions
 * - Respect required fields and validation rules
 * - Handle optional fields correctly
 * - Preserve visitor privacy
 */

import type {
  CollectedField,
  FormWorkflowState,
} from "./types";

/** The forms that exist on the OMNIEL website, matched to their page and
 *  required fields. These are verified against the repository — no invented
 *  forms are included. */
export type FormDefinition = {
  path: string;
  title: string;
  description: string;
  requiredFields: string[];
  optionalFields: string[];
  allFields: string[];
};

export type FormId = "contact" | "partnerships" | "investment";

export const KNOWN_FORMS: Record<string, FormDefinition> = {
  contact: {
    path: "/contact",
    title: "General enquiry",
    description: "Questions about NOVA, VYREN, ARVO, KIWI, or OMNIEL itself.",
    requiredFields: ["name", "email", "message"],
    optionalFields: ["category"],
    allFields: ["name", "email", "category", "message"],
  },
  partnerships: {
    path: "/contact",
    title: "Partnership interest",
    description:
      "Technology, research, robotics, business, infrastructure or something else.",
    requiredFields: ["name", "email", "message"],
    optionalFields: ["category"],
    allFields: ["name", "email", "category", "message"],
  },
  investment: {
    path: "/contact",
    title: "Express interest in supporting OMNIEL",
    description:
      "There's no public fundraising round right now, this just opens a conversation.",
    requiredFields: ["name", "email", "message"],
    optionalFields: ["category"],
    allFields: ["name", "email", "category", "message"],
  },
} as const;

/** The waitlist form (separate from enquiry forms). */
export const WAITLIST_FORM = {
  path: "/waitlist",
  title: "NOVA waitlist",
  description: "Join the waitlist for NOVA, OMNIEL's everyday intelligence assistant.",
  requiredFields: ["name", "email"],
  optionalFields: ["intendedUse"],
  allFields: ["name", "email", "intendedUse"],
};

/** Create a new form workflow state. */
export function createFormWorkflow(
  formId: string,
  alreadyCollected: CollectedField[] = [],
): FormWorkflowState {
  const formDef = KNOWN_FORMS[formId];
  if (!formDef) {
    throw new Error(`Unknown form: ${formId}`);
  }

  const collectedByName = new Map<string, CollectedField>();
  for (const field of alreadyCollected) {
    collectedByName.set(field.name, field);
  }

  const missing = formDef.requiredFields.filter((f) => !collectedByName.has(f));

  return {
    formId,
    collected: alreadyCollected,
    missing,
    reviewed: false,
    confirmed: false,
    submitted: false,
  };
}

/** Add or update a collected field in the workflow state. */
export function collectField(
  state: FormWorkflowState,
  fieldName: string,
  value: string,
  explicitlyProvided: boolean = true,
): FormWorkflowState {
  const formDef = KNOWN_FORMS[state.formId];
  if (!formDef || !formDef.allFields.includes(fieldName as any)) {
    return state; // Unknown field — ignore silently
  }

  const existingIndex = state.collected.findIndex((f) => f.name === fieldName);
  const field: CollectedField = {
    name: fieldName,
    value,
    explicitlyProvided,
    collectedAt: new Date().toISOString(),
  };

  const collected = existingIndex >= 0
    ? [...state.collected.slice(0, existingIndex), field, ...state.collected.slice(existingIndex + 1)]
    : [...state.collected, field];

  const collectedByName = new Map(collected.map((f) => [f.name, f]));
  const missing = formDef.requiredFields.filter((f) => !collectedByName.has(f));

  return {
    ...state,
    collected,
    missing,
    reviewed: false, // Re-collection invalidates prior review
  };
}

/** Get the next missing required field to ask the visitor about. */
export function getNextMissingField(state: FormWorkflowState): string | null {
  return state.missing.length > 0 ? (state.missing[0] ?? "") : null;
}

/** Check whether all required fields are collected. */
export function isComplete(state: FormWorkflowState): boolean {
  return state.missing.length === 0;
}

/** Build a human-readable summary of collected data for visitor review. */
export function buildSummary(state: FormWorkflowState): string {
  const formDef = KNOWN_FORMS[state.formId];
  if (!formDef) return `Unknown form: ${state.formId}`;

  const lines: string[] = [];
  lines.push(`Here's what I have for the **${formDef.title}** form:`);
  lines.push("");

  for (const field of state.collected) {
    const label = fieldNameLabel(field.name);
    lines.push(`- ${label}: ${field.value}`);
  }

  if (state.missing.length > 0) {
    lines.push("");
    lines.push("Still needed:");
    for (const missing of state.missing) {
      lines.push(`- ${fieldNameLabel(missing)}`);
    }
  }

  lines.push("");
  lines.push(
    "I'll submit this for you once you confirm. Would you like me to go ahead?",
  );
  return lines.join("\n");
}

/** Human-readable label for a form field. */
function fieldNameLabel(name: string): string {
  const labels: Record<string, string> = {
    name: "Name",
    email: "Email address",
    category: "Category / area",
    message: "Message",
    intendedUse: "Intended use",
  };
  return labels[name] ?? name;
}

/** Validate an email address format. */
export function isValidEmail(value: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value.trim());
}

/** Validate a required field value. Returns an error message or null. */
export function validateField(
  fieldName: string,
  value: string,
  formDef: FormDefinition | { [key in FormId]: FormDefinition }[FormId],
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${fieldNameLabel(fieldName)} is required.`;

  if (fieldName === "email" && !isValidEmail(trimmed)) {
    return "Please provide a valid email address.";
  }

  if (fieldName === "name" && trimmed.length < 2) {
    return "Please provide your full name.";
  }

  if (fieldName === "message" && trimmed.length < 5) {
    return "Please provide a more detailed message.";
  }

  return null;
}

/** Convert collected fields to a submission payload. */
export function buildSubmissionPayload(
  state: FormWorkflowState,
): Record<string, string> {
  const payload: Record<string, string> = {};
  for (const field of state.collected) {
    payload[field.name] = field.value;
  }
  return payload;
}

/** Mark the workflow as reviewed by the visitor. */
export function markReviewed(state: FormWorkflowState): FormWorkflowState {
  return { ...state, reviewed: true };
}

/** Mark the workflow as confirmed by the visitor. */
export function markConfirmed(state: FormWorkflowState): FormWorkflowState {
  return { ...state, confirmed: true };
}

/** Mark the workflow as submitted with a result. */
export function markSubmitted(
  state: FormWorkflowState,
  result: { ok: boolean; error?: string; reference?: string },
): FormWorkflowState {
  return { ...state, submitted: true, submissionResult: result };
}

/** Check whether a submission has already been attempted (duplicate prevention). */
export function isSubmitted(state: FormWorkflowState): boolean {
  return state.submitted;
}

/** Get a conversational prompt for the next missing field. */
export function promptForMissingField(
  state: FormWorkflowState,
  fieldName: string,
): string {
  const formDef = KNOWN_FORMS[state.formId];
  const alreadyHave = state.collected.length > 0 ? "So far I have" : "";

  const prompts: Record<string, string> = {
    name: "What's your name?",
    email: "What's your email address?",
    category: "What category best describes your inquiry?",
    message: "What would you like to tell us?",
    intendedUse: "What would you like to use NOVA for?",
  };

  const prompt = prompts[fieldName] || `Could you provide ${fieldName}?`;

  if (alreadyHave) {
    const filled = state.collected.map((f) => `${fieldNameLabel(f.name)}: ${f.value}`).join(", ");
    return `${alreadyHave} ${filled}. ${prompt}`;
  }

  return prompt;
}
