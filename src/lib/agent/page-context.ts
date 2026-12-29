/**
 * OMNIEL Website Agent — website context extraction.
 *
 * Extracts structured page context from the DOM and accessibility tree as
 * primary sources. Does not rely on screenshots, manually written page
 * descriptions, or hardcoded page mappings. Extracts only what is needed,
 * avoiding sending entire webpages to the model.
 *
 * This module runs in the browser. All DOM access is guarded so the agent can
 * be tested in jsdom and so a missing element never crashes the agent.
 */

import type { PageContext } from "../agent/types";

/** Selectors used to locate the main content area of a page. */
const MAIN_CONTENT_SELECTORS = [
  "main",
  '[role="main"]',
  "article",
  '[role="region"]',
];

/** Selectors for headings, ordered by importance. */
const HEADING_SELECTORS = ["h1", "h2", "h3", "h4", "h5", "h6"];

/** Max characters of visible text to include in page context. */
const MAX_VISIBLE_TEXT_CHARS = 3000;

/** Max number of interactive elements to include. */
const MAX_INTERACTIVE_ELEMENTS = 50;

/**
 * Extract structured context from the current page.
 *
 * Safe to call multiple times; returns a fresh snapshot each time. Callers
 * should compare snapshots to detect navigation and meaningful changes.
 */
export function extractPageContext(): PageContext {
  const url = typeof window !== "undefined" && window.location ? window.location.href : "";
  const pathname = typeof window !== "undefined" && window.location ? window.location.pathname : "";
  const title = typeof document !== "undefined" ? document.title : "";

  const metaDescription = extractMetaDescription();
  const mainHeading = extractMainHeading();
  const visibleText = extractVisibleText();
  const sections = extractSections();
  const interactiveElements = extractInteractiveElements();
  const forms = extractForms();
  const navigation = extractNavigation();

  return {
    url,
    title,
    pathname,
    metaDescription,
    mainHeading,
    visibleText,
    sections,
    interactiveElements,
    forms,
    navigation,
    capturedAt: new Date().toISOString(),
  };
}

/** Compare two page-context snapshots and report what changed. */
export function comparePageContext(
  previous: PageContext | null,
  current: PageContext,
): {
  changed: boolean;
  urlChanged: boolean;
  titleChanged: boolean;
  contentChanged: boolean;
} {
  if (!previous) {
    return { changed: true, urlChanged: true, titleChanged: true, contentChanged: true };
  }

  const urlChanged = previous.url !== current.url;
  const titleChanged = previous.title !== current.title;
  const contentChanged =
    previous.visibleText !== current.visibleText ||
    previous.mainHeading !== current.mainHeading;

  return {
    changed: urlChanged || titleChanged || contentChanged,
    urlChanged,
    titleChanged,
    contentChanged,
  };
}

/** Determine whether navigation has occurred between two snapshots. */
export function detectNavigation(
  previous: PageContext | null,
  current: PageContext,
): { navigated: boolean; reason?: string } {
  if (!previous) {
    return { navigated: true, reason: "initial context" };
  }

  if (previous.url !== current.url) {
    return { navigated: true, reason: `URL changed: ${previous.url} → ${current.url}` };
  }

  // Same URL but significant content change (e.g. client-side route update
  // without full reload, or dynamic content replacement).
  if (previous.title !== current.title) {
    return { navigated: true, reason: `Page title changed: "${previous.title}" → "${current.title}"` };
  }

  if (previous.visibleText !== current.visibleText && previous.visibleText.length > 0) {
    const changeRatio =
      Math.abs(previous.visibleText.length - current.visibleText.length) /
      Math.max(previous.visibleText.length, current.visibleText.length);
    if (changeRatio > 0.3) {
      return {
        navigated: true,
        reason: `Significant visible-text change (${Math.round(changeRatio * 100)}%)`,
      };
    }
  }

  return { navigated: false };
}

function extractMetaDescription(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const el = document.querySelector('meta[name="description"]');
  return el?.getAttribute("content") || undefined;
}

function extractMainHeading(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const h1 = document.querySelector("h1");
  return h1?.textContent?.trim() || undefined;
}

function extractVisibleText(): string {
  if (typeof document === "undefined") return "";

  // Prefer main content, fall back to body.
  let root: Element | null = null;
  for (const sel of MAIN_CONTENT_SELECTORS) {
    root = document.querySelector(sel);
    if (root) break;
  }
  if (!root) root = document.body;

  const text = root.textContent?.trim() ?? "";
  return text.slice(0, MAX_VISIBLE_TEXT_CHARS);
}

function extractSections(): PageContext["sections"] {
  if (typeof document === "undefined") return [];

  const sections: PageContext["sections"] = [];
  const headings = document.querySelectorAll(HEADING_SELECTORS.join(","));

  for (const h of headings) {
    const level = parseInt(h.tagName.replace("H", ""), 10) || 2;
    const headingText = h.textContent?.trim() || "";

    // Collect following text until the next heading of equal or higher level.
    let sectionText = "";
    let sibling: Element | null = h.nextElementSibling;
    while (sibling && !isHeadingOfLevel(sibling, level)) {
      sectionText += " " + (sibling.textContent?.trim() || "");
      sibling = sibling.nextElementSibling;
    }

    sections.push({
      heading: headingText,
      level,
      text: sectionText.trim().slice(0, 800) || undefined,
    });
  }

  return sections;
}

function isHeadingOfLevel(el: Element | null, level: number): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (!HEADING_SELECTORS.includes(tag)) return false;
  const elLevel = parseInt(tag.replace("H", ""), 10);
  return elLevel <= level;
}

function extractInteractiveElements(): PageContext["interactiveElements"] {
  if (typeof document === "undefined") return [];

  const elements: PageContext["interactiveElements"] = [];

  // Buttons
  document.querySelectorAll("button, [role='button']").forEach((el) => {
    if (elements.length >= MAX_INTERACTIVE_ELEMENTS) return;
    elements.push({
      type: "button",
      accessibleName: el.getAttribute("aria-label") || el.textContent?.trim(),
      id: el.id || undefined,
    });
  });

  // Links
  document.querySelectorAll("a[href], [role='link']").forEach((el) => {
    if (elements.length >= MAX_INTERACTIVE_ELEMENTS) return;
    elements.push({
      type: "link",
      accessibleName: el.getAttribute("aria-label") || el.textContent?.trim(),
      id: el.id || undefined,
      href: el.getAttribute("href") || undefined,
    });
  });

  // Inputs
  document.querySelectorAll("input, select, textarea").forEach((el) => {
    if (elements.length >= MAX_INTERACTIVE_ELEMENTS) return;
    const tag = el.tagName.toLowerCase();
    const type =
      tag === "input" ? ((el as HTMLInputElement).type || "text") : tag;
    elements.push({
      type: (type === "select" || type === "textarea" ? type : "input") as
        | "button" | "link" | "input" | "select" | "textarea",
      accessibleName:
        el.getAttribute("aria-label") ||
        el.getAttribute("placeholder") ||
        el.textContent?.trim(),
      id: el.id || undefined,
      value: (el as HTMLInputElement).value || undefined,
    });
  });

  return elements;
}

function extractForms(): PageContext["forms"] {
  if (typeof document === "undefined") return [];

  const forms: PageContext["forms"] = [];
  document.querySelectorAll("form").forEach((form) => {
    const fields: PageContext["forms"][number]["fields"] = [];
    form.querySelectorAll("input, select, textarea").forEach((field) => {
      const name = field.getAttribute("name") || field.getAttribute("id") || "";
      if (!name) return;
      fields.push({
        name,
        type: (field as HTMLInputElement).type || field.tagName.toLowerCase(),
        required: field.hasAttribute("required"),
        label: findFieldLabel(field) || undefined,
        placeholder: field.getAttribute("placeholder") || undefined,
      });
    });

    forms.push({
      id: form.id || undefined,
      name: form.getAttribute("name") || undefined,
      action: form.getAttribute("action") || undefined,
      method: form.getAttribute("method") || undefined,
      fields,
    });
  });

  return forms;
}

function findFieldLabel(field: Element): string | null {
  const id = field.getAttribute("id");
  if (id) {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label) return label.textContent?.trim() || null;
  }
  // Fall back to aria-label or aria-labelledby.
  const ariaLabel = field.getAttribute("aria-label");
  if (ariaLabel) return ariaLabel;
  const labelledBy = field.getAttribute("aria-labelledby");
  if (labelledBy) {
    const el = document.getElementById(labelledBy);
    if (el) return el.textContent?.trim() || null;
  }
  // Fall back to a nearby label ancestor.
  let parent: Element | null = field.parentElement;
  for (let i = 0; i < 3 && parent; i++) {
    if (parent.tagName.toLowerCase() === "label") {
      return parent.textContent?.trim() || null;
    }
    parent = parent.parentElement;
  }
  return null;
}

function extractNavigation(): PageContext["navigation"] {
  if (typeof document === "undefined") return [];

  const nav: PageContext["navigation"] = [];
  document.querySelectorAll("nav a[href], [role='navigation'] a[href]").forEach((a) => {
    const href = a.getAttribute("href");
    const text = a.textContent?.trim();
    if (href && text) {
      nav.push({ label: text, href });
    }
  });
  return nav;
}

/**
 * Create a compact, model-friendly summary of page context. This is what gets
 * sent to the LLM — not the full snapshot — to keep token usage low.
 */
export function summarizePageContext(context: PageContext): string {
  const lines: string[] = [];
  lines.push(`URL: ${context.url}`);
  lines.push(`Title: ${context.title}`);
  if (context.mainHeading) lines.push(`Main heading: ${context.mainHeading}`);
  if (context.metaDescription) lines.push(`Description: ${context.metaDescription}`);

  if (context.sections.length > 0) {
    lines.push("Sections:");
    for (const s of context.sections.slice(0, 10)) {
      lines.push(`  - ${s.heading}`);
    }
  }

  if (context.forms.length > 0) {
    lines.push("Forms:");
    for (const f of context.forms) {
      const fieldList = f.fields.map((fld) => `${fld.name} (${fld.type}${fld.required ? ", required" : ""})`).join(", ");
      lines.push(`  - ${f.id || f.name || "form"}: ${fieldList}`);
    }
  }

  if (context.navigation.length > 0) {
    lines.push("Navigation:");
    for (const item of context.navigation.slice(0, 10)) {
      lines.push(`  - ${item.label}: ${item.href}`);
    }
  }

  if (context.visibleText) {
    lines.push(`Visible text: ${context.visibleText.slice(0, 800)}`);
  }

  return lines.join("\n");
}
