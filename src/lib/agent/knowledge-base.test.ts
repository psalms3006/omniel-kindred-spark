// @vitest-environment node
import { describe, expect, it, beforeEach } from "vitest";
import {
  retrieveKnowledge,
  readKnowledgeSection,
  loadedChunkCount,
  __resetKnowledgeBaseCache,
} from "@/lib/agent/knowledge-base";
import type { KnowledgeBaseConfig } from "@/lib/agent/types";

const KB_CONFIG: KnowledgeBaseConfig = {
  kbPath: "/knowledge_base.md",
  maxChunks: 5,
  maxChunkChars: 800,
};

beforeEach(() => {
  __resetKnowledgeBaseCache();
});

describe("retrieveKnowledge", () => {
  it("retrieves relevant chunks about NOVA", () => {
    const results = retrieveKnowledge("What is NOVA?", KB_CONFIG);
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.content.toLowerCase().includes("nova"))).toBe(true);
  });

  it("retrieves relevant chunks about partnership", () => {
    const results = retrieveKnowledge("partnership areas", KB_CONFIG);
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.content.toLowerCase().includes("partnership"))).toBe(true);
  });

  it("returns empty array for no matches", () => {
    const results = retrieveKnowledge("asdfghjkl zxcvbnm", KB_CONFIG);
    expect(results).toEqual([]);
  });

  it("returns empty array for empty query", () => {
    const results = retrieveKnowledge("", KB_CONFIG);
    expect(results).toEqual([]);
  });

  it("respects maxChunks limit", () => {
    const results = retrieveKnowledge("OMNIEL", { ...KB_CONFIG, maxChunks: 2 });
    expect(results.length).toBeLessThanOrEqual(2);
  });

  it("reports loaded chunk count", () => {
    retrieveKnowledge("NOVA", KB_CONFIG);
    const count = loadedChunkCount();
    expect(count).toBeGreaterThan(0);
  });
});

describe("readKnowledgeSection", () => {
  it("reads a section by heading", () => {
    const section = readKnowledgeSection("OMNIEL Identity");
    expect(section).not.toBeNull();
    if (section) {
      expect(section.heading).toBe("OMNIEL Identity");
      expect(section.content).toContain("OMNIEL");
    }
  });

  it("returns null for missing section", () => {
    const section = readKnowledgeSection("Nonexistent Section");
    expect(section).toBeNull();
  });
});
