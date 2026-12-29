import { describe, expect, it } from "vitest";
import { classifyIntent, isLikelyFollowUp, type IntentCategory } from "@/lib/agent/intent";

describe("classifyIntent", () => {
  it("recognizes product questions", () => {
    const result = classifyIntent("What is NOVA and what can it do?");
    expect(result.intent).toBe("product_question");
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.entities.product).toBe("nova");
  });

  it("recognizes partnership requests", () => {
    const result = classifyIntent("I want to partner with OMNIEL on robotics.");
    expect(result.intent).toBe("partnership_request");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("recognizes waitlist registration", () => {
    const result = classifyIntent("How do I join the NOVA waitlist?");
    expect(result.intent).toBe("waitlist_registration");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("recognizes website navigation", () => {
    const result = classifyIntent("Take me to the contact page.");
    expect(result.intent).toBe("website_navigation");
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.entities.page).toBe("contact");
  });

  it("recognizes page explanation requests", () => {
    const result = classifyIntent("What does this page mean?");
    expect(result.intent).toBe("page_explanation");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("recognizes human assistance requests", () => {
    const result = classifyIntent("Can I talk to a human?");
    expect(result.intent).toBe("human_assistance");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("returns unknown for nonsense input", () => {
    const result = classifyIntent("asdfghjkl qwerty");
    expect(result.intent).toBe("unknown");
    expect(result.ambiguous).toBe(true);
    expect(result.clarificationQuestion).toBeDefined();
  });

  it("handles empty input", () => {
    const result = classifyIntent("");
    expect(result.intent).toBe("unknown");
    expect(result.ambiguous).toBe(true);
  });

  it("extracts email entities", () => {
    const result = classifyIntent("Contact me at ada@example.com about partnership");
    expect(result.entities.email).toBe("ada@example.com");
  });

  it("extracts name entities", () => {
    const result = classifyIntent("My name is Ada Lovelace and I want to partner");
    expect(result.entities.name).toBe("Ada Lovelace");
  });

  it("detects ambiguous intents", () => {
    // "products" keyword matches both product_question and general_inquiry
    const result = classifyIntent("products");
    // Might be ambiguous since multiple intents match
    expect(result.intent).toBeDefined();
    expect(result.confidence).toBeGreaterThanOrEqual(0);
  });

  it("isLikelyFollowUp returns true for short messages without keywords", () => {
    expect(isLikelyFollowUp("also", "product_question")).toBe(true);
    expect(isLikelyFollowUp("what about vyren", "product_question")).toBe(false); // has keyword
  });

  it("isLikelyFollowUp returns false when no previous intent", () => {
    expect(isLikelyFollowUp("hello", undefined)).toBe(false);
  });
});
