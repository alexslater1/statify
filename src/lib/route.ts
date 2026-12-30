// Which page is showing. It's kept after the # in the address, so the back
// button, reloading and bookmarks work wherever the site is hosted.

import type { Artist, Song } from "./history.ts";

export type Route =
  | { page: "overview" }
  | { page: "artist"; artist: string } // the artist's key
  | { page: "song"; artist: string; song: string }; // both their keys

export const HOME = "#/";

/**
 * An artist's page. It uses the artist's key, since IDs change as exports are
 * added and removed.
 */
export function artistHref({ key }: Artist): string {
  return `#/artist/${encodeURIComponent(key)}`;
}

/** A song's page, with its artist's key too, since titles can be shared. */
export function songHref(song: Song, artist: Artist): string {
  return `#/song/${encodeURIComponent(artist.key)}/${encodeURIComponent(song.key)}`;
}

/** The page for an address's hash. Anything unknown is the overview. */
export function parseRoute(hash: string): Route {
  const [page, ...rest] = hash.replace(/^#\//, "").split("/");
  try {
    const keys = rest.map(decodeURIComponent);
    if (keys.every(Boolean)) {
      if (page === "artist" && keys.length === 1) {
        return { page, artist: keys[0] };
      }
      if (page === "song" && keys.length === 2) {
        return { page, artist: keys[0], song: keys[1] };
      }
    }
  } catch {
    // A mistyped % escape
  }
  return { page: "overview" };
}
