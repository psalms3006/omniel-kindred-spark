// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from "vitest";
import {
  extractPageContext,
  comparePageContext,
  detectNavigation,
  summarizePageContext,
} from "@/lib/agent/page-context";
import type { PageContext } from "@/lib/agent/types";

beforeEach(() => {
  document.body.innerHTML = "";
  history.replaceState(null, "", "/");
  document.title = "";
});

describe("extractPageContext", () => {
  it("extracts URL, title, and main heading from a simple page", () => {
    history.replaceState(null, "", "/about");
    document.title = "About OMNIEL";
    document.body.innerHTML = `
      <main>
        <h1>About OMNIEL</h1>
        <p>OMNIEL is an early-stage AI initiative.</p>
      </main>
    `;

    const ctx = extractPageContext();

    expect(ctx.url).toContain("/about");
    expect(ctx.pathname).toBe("/about");
    expect(ctx.title).toBe("About OMNIEL");
    expect(ctx.mainHeading).toBe("About OMNIEL");
    expect(ctx.visibleText).toContain("OMNIEL is an early-stage AI initiative");
    expect(ctx.capturedAt).toBeDefined();
  });

  it("extracts sections from headings", () => {
    document.body.innerHTML = `
      <main>
        <h1>Main Title</h1>
        <p>Intro text.</p>
        <h2>Section One</h2>
        <p>Content for section one.</p>
        <h2>Section Two</h2>
        <p>Content for section two.</p>
      </main>
    `;

    const ctx = extractPageContext();

    expect(ctx.sections.length).toBeGreaterThanOrEqual(2);
    expect(ctx.sections.find((s) => s.heading === "Section One")).toBeDefined();
    expect(ctx.sections.find((s) => s.heading === "Section Two")).toBeDefined();
  });

  it("extracts forms with fields", () => {
    document.body.innerHTML = `
      <form id="contact" method="POST" action="/api/enquiry">
        <input name="name" data-field="name" required />
        <input name="email" data-field="email" type="email" required />
        <textarea name="message" data-field="message" required></textarea>
      </form>
    `;

    const ctx = extractPageContext();

    expect(ctx.forms.length).toBe(1);
    expect(ctx.forms[0].id).toBe("contact");
    expect(ctx.forms[0].fields.length).toBe(3);
    expect(ctx.forms[0].fields.find((f) => f.name === "name")?.required).toBe(true);
    expect(ctx.forms[0].fields.find((f) => f.name === "email")?.type).toBe("email");
  });

  it("extracts navigation links", () => {
    document.body.innerHTML = `
      <nav>
        <a href="/about">About</a>
        <a href="/products">Products</a>
      </nav>
    `;

    const ctx = extractPageContext();

    expect(ctx.navigation.length).toBe(2);
    expect(ctx.navigation[0]).toEqual({ label: "About", href: "/about" });
    expect(ctx.navigation[1]).toEqual({ label: "Products", href: "/products" });
  });

  it("extracts interactive elements", () => {
    document.body.innerHTML = `
      <button id="submit-btn">Submit</button>
      <a href="/contact" id="contact-link">Contact us</a>
    `;

    const ctx = extractPageContext();

    const buttons = ctx.interactiveElements.filter((e) => e.type === "button");
    const links = ctx.interactiveElements.filter((e) => e.type === "link");
    expect(buttons.length).toBe(1);
    expect(buttons[0].accessibleName).toBe("Submit");
    expect(links.length).toBe(1);
    expect(links[0].href).toBe("/contact");
  });

  it("handles empty document gracefully", () => {
    document.body.innerHTML = "";
    document.title = "";

    const ctx = extractPageContext();

    expect(ctx.title).toBe("");
    expect(ctx.visibleText).toBe("");
    expect(ctx.forms).toEqual([]);
    expect(ctx.sections).toEqual([]);
    expect(ctx.navigation).toEqual([]);
  });
});

describe("comparePageContext", () => {
  it("detects no change between identical snapshots", () => {
    const a: PageContext = {
      url: "/", title: "Home", pathname: "/", visibleText: "hello",
      sections: [], interactiveElements: [], forms: [], navigation: [],
      capturedAt: "t1",
    };
    const b: PageContext = { ...a, capturedAt: "t2" };

    const result = comparePageContext(a, b);
    expect(result.changed).toBe(false);
    expect(result.urlChanged).toBe(false);
    expect(result.titleChanged).toBe(false);
    expect(result.contentChanged).toBe(false);
  });

  it("detects URL change", () => {
    const a: PageContext = {
      url: "/", title: "Home", pathname: "/", visibleText: "hello",
      sections: [], interactiveElements: [], forms: [], navigation: [],
      capturedAt: "t1",
    };
    const b: PageContext = { ...a, url: "/about", pathname: "/about" };

    const result = comparePageContext(a, b);
    expect(result.changed).toBe(true);
    expect(result.urlChanged).toBe(true);
  });

  it("returns all-changed when previous is null", () => {
    const b: PageContext = {
      url: "/", title: "Home", pathname: "/", visibleText: "hello",
      sections: [], interactiveElements: [], forms: [], navigation: [],
      capturedAt: "t1",
    };

    const result = comparePageContext(null, b);
    expect(result.changed).toBe(true);
    expect(result.urlChanged).toBe(true);
    expect(result.titleChanged).toBe(true);
    expect(result.contentChanged).toBe(true);
  });
});

describe("detectNavigation", () => {
  it("detects initial navigation", () => {
    const result = detectNavigation(null, {
      url: "/", title: "Home", pathname: "/", visibleText: "hello",
      sections: [], interactiveElements: [], forms: [], navigation: [],
      capturedAt: "t1",
    });
    expect(result.navigated).toBe(true);
  });

  it("detects URL change as navigation", () => {
    const prev: PageContext = {
      url: "/", title: "Home", pathname: "/", visibleText: "hello",
      sections: [], interactiveElements: [], forms: [], navigation: [],
      capturedAt: "t1",
    };
    const curr: PageContext = { ...prev, url: "/about", pathname: "/about" };

    const result = detectNavigation(prev, curr);
    expect(result.navigated).toBe(true);
    expect(result.reason).toContain("URL changed");
  });

  it("reports no navigation for identical context", () => {
    const ctx: PageContext = {
      url: "/", title: "Home", pathname: "/", visibleText: "hello",
      sections: [], interactiveElements: [], forms: [], navigation: [],
      capturedAt: "t1",
    };

    const result = detectNavigation(ctx, ctx);
    expect(result.navigated).toBe(false);
  });
});

describe("summarizePageContext", () => {
  it("produces a compact summary", () => {
    const ctx: PageContext = {
      url: "/about",
      title: "About OMNIEL",
      pathname: "/about",
      mainHeading: "About OMNIEL",
      metaDescription: "Learn about OMNIEL.",
      visibleText: "OMNIEL is an early-stage AI initiative built from Nigeria.",
      sections: [{ heading: "Team", level: 2 }, { heading: "Principles", level: 2 }],
      interactiveElements: [],
      forms: [],
      navigation: [{ label: "Contact", href: "/contact" }],
      capturedAt: "t1",
    };

    const summary = summarizePageContext(ctx);

    expect(summary).toContain("/about");
    expect(summary).toContain("About OMNIEL");
    expect(summary).toContain("Team");
    expect(summary).toContain("Contact");
  });
});
