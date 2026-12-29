/**
 * OMNIEL Website Agent — page context hook.
 *
 * Extracts structured page context from the DOM on mount and on navigation,
 * so the agent always knows what page the visitor is viewing. Exposes a
 * snapshot and a way to refresh it explicitly.
 */

import { useEffect, useState, useCallback } from "react";
import {
  extractPageContext,
  comparePageContext,
  detectNavigation,
  type PageContext,
} from "@/lib/agent";

export function usePageContext(): {
  context: PageContext | null;
  refresh: () => PageContext | null;
  navigated: boolean;
} {
  const [context, setContext] = useState<PageContext | null>(null);
  const [navigated, setNavigated] = useState(false);

  const capture = useCallback((): PageContext | null => {
    const next = extractPageContext();
    setContext((prev) => {
      const changed = comparePageContext(prev, next);
      setNavigated(changed.urlChanged || changed.titleChanged || changed.contentChanged);
      return next;
    });
    return next;
  }, []);

  useEffect(() => {
    const first = capture();

    // Listen for navigation (popstate) and TanStack Router navigation.
    const handlePopState = () => {
      setTimeout(capture, 50); // Let the DOM update after navigation.
    };
    window.addEventListener("popstate", handlePopState);

    // Also watch for clicks on anchor links (client-side navigation).
    const handleClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]");
      if (link) {
        const href = link.getAttribute("href");
        if (href && href.startsWith("/") && !href.startsWith("//")) {
          setTimeout(capture, 100);
        }
      }
    };
    document.addEventListener("click", handleClick, true);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("click", handleClick, true);
    };
  }, [capture]);

  return { context, refresh: capture, navigated };
}
