/**
 * OMNIEL Website Agent — intent recognition.
 *
 * Classifies visitor intent and extracts relevant entities. Uses a
 * rule-based classifier as the primary mechanism (deterministic, no external
 * dependency), with an optional LLM-powered refinement when a model provider
 * is configured.
 *
 * The classifier does not force every conversation into a predefined workflow:
 * ambiguous intents return `ambiguous: true` with a suggested clarification
 * question, and the agent asks rather than guessing.
 */

import type {
  IntentResult,
  IntentCategory,
} from "./types";

export type { IntentCategory };

/** Keywords associated with each intent category. */
const INTENT_KEYWORDS: Record<IntentCategory, string[]> = {
  general_inquiry: [
    "question", "ask", "information", "tell me", "what is", "who is",
    "where", "when", "how", "help", "hi", "hello", "hey", "good morning",
    "good afternoon", "good evening",
  ],
  product_question: [
    "nova", "vyren", "arvo", "kiwi", "product", "capabilities", "features",
    "what does", "what can", "omniel's", "ecosystem",
  ],
  service_inquiry: [
    "service", "services", "offering", "offer", "provide", "solution",
    "what do you do", "what do you build",
  ],
  partnership_request: [
    "partner", "partnership", "collaborate", "collaboration", "work with",
    "technology integration", "joint", "alliance",
  ],
  sponsorship_request: [
    "sponsor", "sponsorship", "sponsor us", "fund", "investment", "invest",
    "backing", "sponsor om",
  ],
  waitlist_registration: [
    "waitlist", "join the waitlist", "sign up", "sign-up", "nova waitlist",
    "waiting list", "early access", "notify me",
  ],
  website_navigation: [
    "go to", "take me", "navigate", "open", "show me", "find", "where is",
    "scroll", "page", "section", "contact page", "about page",
  ],
  page_explanation: [
    "explain", "explanation", "what does this", "this page", "what am i",
    "what is this section", "describe", "breakdown", "summary of this",
    "page mean", "section mean",
  ],
  technical_question: [
    "technical", "architecture", "api", "sdk", "integration", "mcp",
    "offline", "memory", "vision", "voice", "model", "llm",
  ],
  follow_up: [
    "also", "and", "then", "next", "after that", "what about", "how about",
    "more", "else", "further",
  ],
  human_assistance: [
    "human", "person", "talk to someone", "representative", "support",
    "contact", "email", "escalate", "agent", "real person",
  ],
  unknown: [],
};

/** Entities extracted alongside intent. */
interface EntityPatterns {
  product: RegExp;
  form: RegExp;
  page: RegExp;
  section: RegExp;
  email: RegExp;
  name: RegExp;
}

const ENTITY_PATTERNS: EntityPatterns = {
  product: /\b(nova|vyren|arvo|kiwi)\b/i,
  form: /\b(contact|partnership|partnerships|investment|general enquiry|waitlist)\b/i,
  page: /\b(home|about|products|nova|contact|research|technology|privacy)\b/i,
  section: /\b(ecosystem|compare|belief|vision|team|directions|offline|capabilities|audience|future)\b/i,
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  name: /\b([Mm]y name is|[Ii] am|[Ii]'m|[Cc]all me)\s+([A-Z][a-zA-Z'-]*(?:\s+[A-Z][a-zA-Z'-]*){0,2})\b/,
};

/**
 * Score an intent based on keyword matches in the text.
 */
function scoreIntent(text: string, intent: IntentCategory): number {
  const keywords = INTENT_KEYWORDS[intent];
  let score = 0;
  const lower = text.toLowerCase();
  for (const kw of keywords) {
    if (lower.includes(kw.toLowerCase())) score += 1;
  }
  return score;
}

/** Extract entities from visitor text. */
function extractEntities(text: string): Record<string, unknown> {
  const entities: Record<string, unknown> = {};

  const productMatch = text.match(ENTITY_PATTERNS.product);
  if (productMatch) entities["product"] = (productMatch[1] ?? "").toLowerCase();

  const formMatch = text.match(ENTITY_PATTERNS.form);
  if (formMatch) entities["form"] = (formMatch[1] ?? "").toLowerCase();

  const pageMatch = text.match(ENTITY_PATTERNS.page);
  if (pageMatch) entities["page"] = (pageMatch[1] ?? "").toLowerCase();

  const sectionMatch = text.match(ENTITY_PATTERNS.section);
  if (sectionMatch) entities["section"] = (sectionMatch[1] ?? "").toLowerCase();

  const emailMatch = text.match(ENTITY_PATTERNS.email);
  if (emailMatch) entities["email"] = emailMatch[0];

  const nameMatch = text.match(ENTITY_PATTERNS.name);
  if (nameMatch) entities["name"] = (nameMatch[2] ?? "").trim();

  return entities;
}

/**
 * Classify visitor intent using keyword matching.
 *
 * Returns the best-matching intent, a confidence score, extracted entities,
 * and whether the intent is ambiguous (needs clarification).
 */
export function classifyIntent(
  text: string,
  context?: { previousIntent?: IntentCategory; recentMessages?: string[] },
): IntentResult {
  const lower = text.toLowerCase().trim();

  if (lower.length === 0) {
    return {
      intent: "unknown",
      confidence: 0,
      entities: {},
      ambiguous: true,
      clarificationQuestion:
        "I didn't quite catch that. Could you rephrase your question?",
    };
  }

  const scores: Record<IntentCategory, number> = {} as Record<IntentCategory, number>;
  for (const intent of Object.keys(INTENT_KEYWORDS) as IntentCategory[]) {
    scores[intent] = scoreIntent(lower, intent);
  }

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const topIntent = (sorted[0] ?? ["", 0])[0] as IntentCategory;
  const topScore = (sorted[0] ?? ["", 0])[1];
  const secondScore = sorted[1]?.[1] ?? 0;

  const entities = extractEntities(text);

  // No keyword matched at all — unknown intent.
  if (topScore === 0) {
    return {
      intent: "unknown",
      confidence: 0,
      entities,
      ambiguous: true,
      clarificationQuestion:
        "I'm not sure I understand. Are you asking about OMNIEL's products, " +
        "looking for a specific page, or something else?",
    };
  }

  // Top intent is close to second best — ambiguous.
  const isAmbiguous = topScore > 0 && topScore - secondScore <= 1;

  // Confidence based on top score relative to text length.
  const confidence = Math.min(0.95, 0.5 + topScore * 0.15);

  let clarificationQuestion: string | undefined;
  if (isAmbiguous) {
    const alternatives = sorted
      .slice(0, 3)
      .filter(([, s]) => s > 0)
      .map(([intent]) => intentLabel(intent as IntentCategory))
      .join(", ");
    clarificationQuestion =
      "It sounds like you might be asking about more than one thing. " +
      `Are you interested in ${alternatives}?`;
  }

  return {
    intent: topIntent,
    confidence,
    entities,
    ambiguous: isAmbiguous,
    clarificationQuestion,
  };
}

function intentLabel(intent: IntentCategory): string {
  const labels: Record<IntentCategory, string> = {
    general_inquiry: "a general question",
    product_question: "OMNIEL's products",
    service_inquiry: "OMNIEL's services",
    partnership_request: "a partnership",
    sponsorship_request: "sponsorship",
    waitlist_registration: "the NOVA waitlist",
    website_navigation: "navigating the website",
    page_explanation: "explaining a page",
    technical_question: "a technical question",
    follow_up: "a follow-up",
    human_assistance: "speaking with a person",
    unknown: "something else",
  };
  return labels[intent];
}

/**
 * Determine whether a visitor message is likely a follow-up to the previous
 * turn (short, no new intent keywords, references prior context).
 *
 * The "follow_up" intent keywords (also, and, then, next, etc.) are excluded
 * from the keyword check — they signal continuation, not a new intent.
 */
export function isLikelyFollowUp(
  text: string,
  previousIntent: IntentCategory | undefined,
): boolean {
  if (!previousIntent) return false;
  const lower = text.toLowerCase().trim();
  const words = lower.split(/\s+/).length;
  // Short messages with no strong intent keywords are likely follow-ups.
  if (words > 12) return false;
  const hasKeyword = Object.entries(INTENT_KEYWORDS).some(([intent, kws]) => {
    // Skip the follow_up bucket — its words indicate continuation.
    if (intent === "follow_up") return false;
    return kws.some((kw) => lower.includes(kw.toLowerCase()));
  });
  return !hasKeyword;
}
