import { describe, expect, it } from "vitest";
import {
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
  KNOWN_FORMS,
  WAITLIST_FORM,
} from "@/lib/agent/form-workflow";
import type { CollectedField } from "@/lib/agent/types";

describe("KNOWN_FORMS", () => {
  it("contains contact, partnerships, and investment forms", () => {
    expect(KNOWN_FORMS.contact).toBeDefined();
    expect(KNOWN_FORMS.partnerships).toBeDefined();
    expect(KNOWN_FORMS.investment).toBeDefined();
  });

  it("has correct required fields", () => {
    expect(KNOWN_FORMS.contact.requiredFields).toEqual(["name", "email", "message"]);
    expect(KNOWN_FORMS.contact.optionalFields).toEqual(["category"]);
  });
});

describe("WAITLIST_FORM", () => {
  it("has correct fields", () => {
    expect(WAITLIST_FORM.requiredFields).toEqual(["name", "email"]);
    expect(WAITLIST_FORM.optionalFields).toEqual(["intendedUse"]);
  });
});

describe("createFormWorkflow", () => {
  it("creates a workflow with missing required fields", () => {
    const state = createFormWorkflow("contact");
    expect(state.formId).toBe("contact");
    expect(state.missing).toEqual(["name", "email", "message"]);
    expect(state.reviewed).toBe(false);
    expect(state.confirmed).toBe(false);
    expect(state.submitted).toBe(false);
  });

  it("pre-populates collected fields", () => {
    const pre: CollectedField[] = [{ name: "name", value: "Ada", explicitlyProvided: true, collectedAt: new Date().toISOString() }];
    const state = createFormWorkflow("contact", pre);
    expect(state.missing).toEqual(["email", "message"]);
    expect(state.collected).toHaveLength(1);
  });

  it("throws on unknown form", () => {
    expect(() => createFormWorkflow("newsletter" as any)).toThrow();
  });
});

describe("collectField", () => {
  it("adds a collected field and updates missing", () => {
    const state = createFormWorkflow("contact");
    const next = collectField(state, "name", "Ada");
    expect(next.collected).toHaveLength(1);
    expect(next.collected[0].value).toBe("Ada");
    expect(next.missing).toEqual(["email", "message"]);
  });

  it("updates an existing field", () => {
    const state = createFormWorkflow("contact");
    const step1 = collectField(state, "name", "Ada");
    const step2 = collectField(step1, "name", "Ada Lovelace");
    expect(step2.collected).toHaveLength(1);
    expect(step2.collected[0].value).toBe("Ada Lovelace");
  });

  it("ignores unknown fields", () => {
    const state = createFormWorkflow("contact");
    const next = collectField(state, "phone", "555-1234");
    expect(next.collected).toHaveLength(0);
    expect(next.missing).toEqual(["name", "email", "message"]);
  });
});

describe("getNextMissingField", () => {
  it("returns the first missing field", () => {
    const state = createFormWorkflow("contact");
    expect(getNextMissingField(state)).toBe("name");
  });

  it("returns null when complete", () => {
    const state = createFormWorkflow("contact");
    const complete = collectField(collectField(collectField(state, "name", "Ada"), "email", "ada@example.com"), "message", "Hi");
    expect(getNextMissingField(complete)).toBeNull();
  });
});

describe("isComplete", () => {
  it("returns false when fields are missing", () => {
    expect(isComplete(createFormWorkflow("contact"))).toBe(false);
  });

  it("returns true when all required fields collected", () => {
    const state = createFormWorkflow("contact");
    const complete = collectField(collectField(collectField(state, "name", "Ada"), "email", "ada@example.com"), "message", "Hi");
    expect(isComplete(complete)).toBe(true);
  });
});

describe("buildSummary", () => {
  it("builds a readable summary", () => {
    const state = createFormWorkflow("contact");
    const filled = collectField(collectField(collectField(state, "name", "Ada"), "email", "ada@example.com"), "message", "Hello OMNIEL");
    const summary = buildSummary(filled);
    expect(summary).toContain("General enquiry");
    expect(summary).toContain("Ada");
    expect(summary).toContain("ada@example.com");
    expect(summary).toContain("Hello OMNIEL");
  });

  it("lists missing fields when incomplete", () => {
    const state = createFormWorkflow("contact");
    const partial = collectField(state, "name", "Ada");
    const summary = buildSummary(partial);
    expect(summary).toContain("Still needed");
    expect(summary).toContain("Email address");
  });
});

describe("isValidEmail", () => {
  it("accepts valid emails", () => {
    expect(isValidEmail("ada@example.com")).toBe(true);
    expect(isValidEmail("user.name@domain.co.uk")).toBe(true);
  });

  it("rejects invalid emails", () => {
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("@domain.com")).toBe(false);
  });
});

describe("validateField", () => {
  it("accepts valid values", () => {
    expect(validateField("name", "Ada Lovelace", KNOWN_FORMS.contact)).toBeNull();
    expect(validateField("email", "ada@example.com", KNOWN_FORMS.contact)).toBeNull();
  });

  it("rejects empty required fields", () => {
    expect(validateField("name", "", KNOWN_FORMS.contact)).toContain("Name");
    expect(validateField("email", "", KNOWN_FORMS.contact)).toContain("Email");
  });

  it("rejects invalid emails", () => {
    expect(validateField("email", "bad-email", KNOWN_FORMS.contact)).toContain("valid email");
  });

  it("rejects short names", () => {
    expect(validateField("name", "A", KNOWN_FORMS.contact)).toContain("full name");
  });

  it("rejects short messages", () => {
    expect(validateField("message", "Hi", KNOWN_FORMS.contact)).toContain("detailed");
  });
});

describe("buildSubmissionPayload", () => {
  it("converts collected fields to payload", () => {
    const state = createFormWorkflow("contact");
    const filled = collectField(collectField(collectField(state, "name", "Ada"), "email", "ada@example.com"), "message", "Hi");
    const payload = buildSubmissionPayload(filled);
    expect(payload).toEqual({ name: "Ada", email: "ada@example.com", message: "Hi" });
  });
});

describe("markReviewed / markConfirmed / markSubmitted", () => {
  it("tracks review and confirmation state", () => {
    let state = createFormWorkflow("contact");
    expect(state.reviewed).toBe(false);
    expect(state.confirmed).toBe(false);

    state = markReviewed(state);
    expect(state.reviewed).toBe(true);

    state = markConfirmed(state);
    expect(state.confirmed).toBe(true);
  });

  it("tracks submission", () => {
    let state = createFormWorkflow("contact");
    expect(isSubmitted(state)).toBe(false);

    state = markSubmitted(state, { ok: true, reference: "ref-123" });
    expect(isSubmitted(state)).toBe(true);
    expect(state.submissionResult).toEqual({ ok: true, reference: "ref-123" });
  });
});

describe("promptForMissingField", () => {
  it("returns a conversational prompt", () => {
    const state = createFormWorkflow("contact");
    const prompt = promptForMissingField(state, "email");
    expect(prompt).toContain("email");
  });

  it("includes already-collected info", () => {
    const state = createFormWorkflow("contact");
    const filled = collectField(state, "name", "Ada");
    const prompt = promptForMissingField(filled, "email");
    expect(prompt).toContain("Ada");
  });
});
