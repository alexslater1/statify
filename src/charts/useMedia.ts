import { useCallback, useSyncExternalStore } from "react";

// Where the stylesheets change layout
export const PHONE = "(max-width: 520px)";
export const TABLET = "(max-width: 860px)";

/** Whether the page matches a media query. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
