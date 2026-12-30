// Which page is showing. It's kept after the # in the address, so the back
// button, reloading and bookmarks work wherever the site is hosted.

import type { Artist } from "./history.ts";

export type Route = { page: "overview" } | { page: "artist"; key: string };

export const HOME = "#/";

/**
 * An artist's page. It uses the artist's key, since IDs change as exports are
 * added and removed.
 */
export function artistHref({ key }: Artist): string {
  return `#/artist/${encodeURIComponent(key)}`;
}

/** The page for an address's hash. Anything unknown is the overview. */
export function parseRoute(hash: string): Route {
  const key = /^#\/artist\/([^/]+)$/.exec(hash)?.[1];
  if (key === undefined) return { page: "overview" };
  try {
    return { page: "artist", key: decodeURIComponent(key) };
  } catch {
    return { page: "overview" }; // a mistyped % escape
  }
}
