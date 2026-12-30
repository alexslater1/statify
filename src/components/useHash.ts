import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { pagePath } from "../lib/route.ts";
import { rememberScroll, savedPageScroll } from "./scroll.ts";

const SETTLE_MS = 500;

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/**
 * The address's hash, which says what page to show. Each new page opens at the
 * top, and going back returns to where the page was scrolled to.
 */
export function useHash(): string {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );

  const path = pagePath(hash); // other dates are still the same page

  // The browser would restore the scroll before the page is drawn
  useEffect(() => {
    window.history.scrollRestoration = "manual";
    const remember = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('a[href^="#"]')) {
        rememberScroll();
      }
    };
    document.addEventListener("click", remember, true);
    return () => {
      window.history.scrollRestoration = "auto";
      document.removeEventListener("click", remember, true);
    };
  }, []);
  useLayoutEffect(() => {
    const y = savedPageScroll();
    window.scrollTo(0, y);
    if (y === 0) return;
    // Charts change height as they're measured and drawn, which moves the
    // page, so hold the place until they've settled
    const observer = new ResizeObserver(() => window.scrollTo(0, y));
    observer.observe(document.body);
    const settled = setTimeout(() => observer.disconnect(), SETTLE_MS);
    return () => {
      observer.disconnect();
      clearTimeout(settled);
    };
  }, [path]);

  return hash;
}
