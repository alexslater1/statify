// Which page is showing. It's kept after the # in the address, so the back
// button, reloading and bookmarks work wherever the site is hosted.

import type { Album, Artist, Song } from "./history.ts";
import { isDay } from "./stats/dates.ts";
import type { Period } from "./stats/period.ts";

type Page =
  | { page: "overview" }
  | { page: "artist"; artist: string } // the artist's key
  | { page: "song"; artist: string; song: string } // both their keys
  | { page: "album"; artist: string; album: string }; // the same

/** A page, and the dates it's showing: null for all time. */
export type Route = Page & { dates: Period | null };

/** The dates chosen, for the end of a page's address. */
export function datesQuery(dates: Period | null): string {
  return dates ? `?from=${dates.first}&to=${dates.last}` : "";
}

export function homeHref(dates: Period | null): string {
  return `#/${datesQuery(dates)}`;
}

/**
 * An artist's page. It uses the artist's key, since IDs change as exports are
 * added and removed.
 */
export function artistHref({ key }: Artist, dates: Period | null): string {
  return `#/artist/${encodeURIComponent(key)}${datesQuery(dates)}`;
}

/** A song's page, with its artist's key too, since titles can be shared. */
export function songHref(
  song: Song,
  artist: Artist,
  dates: Period | null,
): string {
  return `#/song/${encodeURIComponent(artist.key)}/${encodeURIComponent(song.key)}${datesQuery(dates)}`;
}

/** An album's page, like a song's. */
export function albumHref(
  album: Album,
  artist: Artist,
  dates: Period | null,
): string {
  return `#/album/${encodeURIComponent(artist.key)}/${encodeURIComponent(album.key)}${datesQuery(dates)}`;
}

/** An address's hash without its dates, so it's the same for all of them. */
export function pagePath(hash: string): string {
  return hash.split("?")[0] || "#/";
}

/** The page for an address's hash. Anything unknown is the overview. */
export function parseRoute(hash: string): Route {
  return { ...parsePage(pagePath(hash)), dates: parseDates(hash) };
}

function parsePage(path: string): Page {
  const [page, ...rest] = path.replace(/^#\//, "").split("/");
  try {
    const keys = rest.map(decodeURIComponent);
    if (keys.every(Boolean)) {
      if (page === "artist" && keys.length === 1) {
        return { page, artist: keys[0] };
      }
      if (page === "song" && keys.length === 2) {
        return { page, artist: keys[0], song: keys[1] };
      }
      if (page === "album" && keys.length === 2) {
        return { page, artist: keys[0], album: keys[1] };
      }
    }
  } catch {
    // A mistyped % escape
  }
  return { page: "overview" };
}

function parseDates(hash: string): Period | null {
  const query = new URLSearchParams(hash.split("?")[1]);
  const first = query.get("from") ?? "";
  const last = query.get("to") ?? "";
  return isDay(first) && isDay(last) && first <= last ? { first, last } : null;
}
