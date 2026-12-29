/**
 * OMNIEL Website Agent — knowledge base retrieval.
 *
 * Loads `knowledge_base.md` (the institutional knowledge source), chunks it,
 * and provides term-frequency retrieval that complements live page context.
 *
 * The knowledge base and live website context complement each other. Neither
 * automatically overrides verified information from the other; the orchestrator
 * resolves contradictions by preferring the knowledge base for institutional
 * facts and the live page for current page-specific state.
 */

import type { AgentConfig, KnowledgeChunk, KnowledgeBaseConfig } from "./types";
import { KnowledgeBaseError } from "./types";

/** The knowledge base markdown, loaded as a raw string at build time. */
import KB_TEXT from "../../../knowledge_base.md?raw";

const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "is", "are", "was", "were", "be", "been",
  "being", "to", "of", "in", "on", "at", "for", "with", "about", "as", "by",
  "from", "it", "its", "this", "that", "these", "those", "what", "who", "whom",
  "which", "when", "where", "why", "how", "do", "does", "did", "can", "could",
  "would", "should", "tell", "me", "you", "your", "i", "we", "us", "our", "they",
  "them", "their", "please", "there", "has", "have", "had", "any", "more", "much",
  "many", "know", "said", "say", "says", "give", "get", "got", "use", "used",
  "also", "omniel",
]);

/** A parsed knowledge-base chunk. */
interface ParsedChunk {
  id: string;
  heading: string;
  content: string;
  tokens: string[];
}

let chunksCache: ParsedChunk[] | null = null;
let loadError: Error | null = null;

function parseChunks(text: string): ParsedChunk[] {
  const chunks: ParsedChunk[] = [];
  const lines = text.split("\n");
  let currentHeading = "";
  let currentContent: string[] = [];
  let chunkIndex = 0;

  function flush() {
    if (currentContent.length === 0) return;
    const content = currentContent.join("\n").trim();
    const tokens = tokenize(`${currentHeading} ${content}`);
    chunks.push({
      id: `kb-${chunkIndex++}`,
      heading: currentHeading,
      content,
      tokens,
    });
    currentContent = [];
  }

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentHeading = (headingMatch[2] ?? "").trim();
      continue;
    }
    currentContent.push(line);
  }
  flush();

  return chunks;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function countOccurrences(haystack: string, needle: string): number {
  let n = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    n += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return n;
}

function excerptAround(text: string, queryTerms: string[], size = 500): string {
  if (text.length <= size) return text;
  const lower = text.toLowerCase();
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < lower.length; i += 100) {
    const window = lower.slice(i, i + size);
    let score = 0;
    for (const t of queryTerms) score += countOccurrences(window, t);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best === -1) return text.slice(0, size).trim();
  const start = Math.max(0, best - 60);
  const slice = text.slice(start, start + size).trim();
  return (start > 0 ? "... " : "") + slice + (start + size < text.length ? " ..." : "");
}

function getChunks(): ParsedChunk[] {
  if (!chunksCache) {
    if (!KB_TEXT || KB_TEXT.trim().length === 0) {
      loadError = new Error(
        "Knowledge base content is empty. knowledge_base.md may not have been loaded.",
      );
      chunksCache = [];
    } else {
      chunksCache = parseChunks(KB_TEXT);
    }
  }
  return chunksCache;
}

/** Test seam: reset the chunk cache and reload. */
export function __resetKnowledgeBaseCache(): void {
  chunksCache = null;
  loadError = null;
}

/**
 * Retrieve relevant knowledge-base chunks for a query.
 *
 * Term-frequency scoring (same approach as site-content.ts): the corpus is
 * one organization's own writing, so literal name/product matches are strong
 * signals. Embeddings would add an API dependency, latency, and a second
 * failure mode for no gain at this size.
 */
export function retrieveKnowledge(
  query: string,
  config: KnowledgeBaseConfig,
): KnowledgeChunk[] {
  const queryTerms = query
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

  if (queryTerms.length === 0) return [];

  const chunks = getChunks();
  if (chunks.length === 0) {
    if (loadError) throw new KnowledgeBaseError(loadError.message, false);
    return [];
  }

  const scored = chunks.map((chunk) => {
    const haystack = `${chunk.heading} ${chunk.content}`.toLowerCase();
    let score = 0;
    for (const t of queryTerms) {
      score += countOccurrences(haystack, t);
      if (chunk.heading.toLowerCase().includes(t)) score += 4;
    }
    return { chunk, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, config.maxChunks)
    .map(({ chunk }) => ({
      content: excerptAround(chunk.content, queryTerms, config.maxChunkChars),
      source: chunk.heading ? `knowledge_base.md — ${chunk.heading}` : "knowledge_base.md",
      relevanceScore: 1,
    }));
}

/**
 * Read a section of the knowledge base by heading (for "what does the KB say
 * about X" style asks).
 */
export function readKnowledgeSection(
  heading: string,
): { heading: string; content: string } | null {
  const chunks = getChunks();
  const chunk = chunks.find((c) => c.heading.toLowerCase() === heading.toLowerCase());
  if (!chunk) return null;
  return { heading: chunk.heading, content: chunk.content };
}

/** Number of chunks currently loaded (operational signal). */
export function loadedChunkCount(): number {
  return getChunks().length;
}
