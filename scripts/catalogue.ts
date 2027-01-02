import { matchKey } from "../src/lib/names.ts";
import { trackKey } from "../src/lib/realAlbums.ts";

/** An album's details on MusicBrainz. Its editions share an ID. */
export interface FoundAlbum {
  id: string;
  title: string;
  /** Album, EP or Single, then any others, such as Live or Compilation. */
  types: string[];
  /** Such as 1997-05-21 or 1997. Empty if it isn't known. */
  released: string;
  /** One for each number of tracks, the most common first. */
  editions: Edition[];
}

export interface Edition {
  /** How many releases have this many tracks. */
  releases: number;
  tracks: Track[];
}

export interface Track {
  title: string;
  /** Milliseconds, or null if it isn't known. */
  length: number | null;
}

/** Asks MusicBrainz for a path, such as "release", with a search. */
export type Ask = <Answer>(
  path: string,
  search: Record<string, string>,
) => Promise<Answer>;

/** An album in the exports, with the titles of the songs played from it. */
export interface PlayedAlbum {
  artist: string;
  title: string;
  songs: string[];
}

interface ReleaseGroup {
  id: string;
  title: string;
  "primary-type"?: string | null;
  "secondary-types"?: string[];
}

interface FoundGroup extends ReleaseGroup {
  count: number;
  "first-release-date"?: string;
  "artist-credit": { name: string; joinphrase?: string }[];
}

interface Recording {
  title: string;
  releases?: {
    status?: string;
    date?: string;
    "release-group": ReleaseGroup;
  }[];
}

interface Release {
  date?: string;
  media: { tracks?: Track[] }[];
}

type Candidate = Omit<FoundAlbum, "editions">;

/** How many albums to search for in one request. */
export const BATCH = 10;
/** A new album needs this many of its songs played, as an EP can have four. */
export const NEW_ALBUM_SONGS = 4;
// Different albums can share a name, but rarely more than this
const MAX_TRIES = 3;
// How much of what's been played has to be on an album to stop looking, and to
// match it at all
const GOOD_FIT = 0.8;
const WORST_FIT = 0.5;

/**
 * The real album for each of up to BATCH played ones, or null where there
 * isn't one. An album is only matched if at least half the songs played from it
 * are on it, as a title alone can belong to several.
 */
export async function findAlbums(
  played: PlayedAlbum[],
  ask: Ask,
): Promise<(FoundAlbum | null)[]> {
  const { "release-groups": groups } = await ask<{
    "release-groups": FoundGroup[];
  }>("release-group", {
    query: played
      .map(
        ({ artist, title }) =>
          `(releasegroup:${quote(withoutEp(title))} AND artist:${quote(artist)})`,
      )
      .join(" OR "),
  });

  const found: (FoundAlbum | null)[] = [];
  for (const album of played) {
    const named = groups
      .filter((g) => isBy(g, album.artist) && isSameTitle(g.title, album.title))
      .toSorted((a, b) => b.count - a.count)
      .map((g) => toCandidate(g, g["first-release-date"]));
    found.push(
      (await bestFit(named, album.songs, ask)) ??
        (await findRenamed(album, named, ask)),
    );
  }
  return found;
}

/**
 * Albums and EPs with at least NEW_ALBUM_SONGS of an artist's songs, for songs
 * the exports don't name an album for. Live albums and compilations are left
 * out, as the songs on those are usually from somewhere else.
 */
export async function findNewAlbums(
  artist: string,
  songs: string[],
  ask: Ask,
): Promise<FoundAlbum[]> {
  const candidates = (await findBySongs(artist, songs, ask)).filter(
    ({ types }) =>
      types.length === 1 && (types[0] === "Album" || types[0] === "EP"),
  );
  const left = new Set(songs.map(trackKey));
  const found: FoundAlbum[] = [];
  for (const candidate of candidates.slice(0, MAX_TRIES)) {
    if (left.size < NEW_ALBUM_SONGS) break;
    const album = await loadEditions(candidate, ask);
    const on = [...tracksOf(album)].filter((key) => left.has(key));
    if (on.length < NEW_ALBUM_SONGS) continue;
    for (const key of on) left.delete(key);
    found.push(album);
  }
  return found;
}

/** An album under a longer or shorter title, such as "II" for "Lanterns II". */
async function findRenamed(
  { artist, title, songs }: PlayedAlbum,
  tried: Candidate[],
  ask: Ask,
): Promise<FoundAlbum | null> {
  // With only a few songs, too many albums would fit
  if (songs.length < NEW_ALBUM_SONGS) return null;
  const key = titleKey(title);
  const candidates = (await findBySongs(artist, songs, ask)).filter((c) => {
    const other = titleKey(c.title);
    return (
      !tried.some(({ id }) => id === c.id) &&
      c.types[0] !== "Single" &&
      (other.includes(key) || key.includes(other))
    );
  });
  // The closest title first, so "Lanterns" before "Lanterns / Sundials"
  const distance = (c: Candidate) =>
    Math.abs(titleKey(c.title).length - key.length);
  return bestFit(
    candidates.toSorted((a, b) => distance(a) - distance(b)),
    songs,
    ask,
  );
}

/** What an artist's songs are on, those with the most of them first. */
async function findBySongs(
  artist: string,
  songs: string[],
  ask: Ask,
): Promise<Candidate[]> {
  const wanted = new Set(songs.map(trackKey));
  const groups = new Map<string, { candidate: Candidate; on: Set<string> }>();
  for (let i = 0; i < songs.length; i += BATCH) {
    const titles = songs
      .slice(i, i + BATCH)
      .map((song) => `recording:${quote(song)}`);
    const { recordings } = await ask<{ recordings: Recording[] }>("recording", {
      query: `artist:${quote(artist)} AND status:official AND (${titles.join(" OR ")})`,
    });
    for (const { title, releases = [] } of recordings) {
      const key = trackKey(title);
      if (!wanted.has(key)) continue;
      for (const { date = "", "release-group": group } of releases) {
        let entry = groups.get(group.id);
        if (!entry) {
          entry = { candidate: toCandidate(group, date), on: new Set() };
          groups.set(group.id, entry);
        }
        const { candidate } = entry;
        if (date && (!candidate.released || date < candidate.released)) {
          candidate.released = date;
        }
        entry.on.add(key);
      }
    }
  }
  return [...groups.values()]
    .toSorted(
      (a, b) =>
        b.on.size - a.on.size ||
        a.candidate.types.length - b.candidate.types.length,
    )
    .map(({ candidate }) => candidate);
}

async function bestFit(
  candidates: Candidate[],
  songs: string[],
  ask: Ask,
): Promise<FoundAlbum | null> {
  const keys = new Set(songs.map(trackKey));
  let best: FoundAlbum | null = null;
  let bestShare = 0;
  for (const candidate of candidates.slice(0, MAX_TRIES)) {
    const album = await loadEditions(candidate, ask);
    const tracks = tracksOf(album);
    const share = [...keys].filter((key) => tracks.has(key)).length / keys.size;
    if (share >= GOOD_FIT) return album;
    if (share >= WORST_FIT && share > bestShare) {
      best = album;
      bestShare = share;
    }
  }
  return best;
}

async function loadEditions(
  candidate: Candidate,
  ask: Ask,
): Promise<FoundAlbum> {
  const { releases } = await ask<{ releases: Release[] }>("release", {
    "release-group": candidate.id,
    status: "official",
    inc: "recordings",
  });
  const editions = new Map<number, Edition>();
  for (const { media } of releases) {
    const tracks = media.flatMap((m) =>
      (m.tracks ?? []).map(({ title, length }) => ({ title, length })),
    );
    if (tracks.length === 0) continue;
    const same = editions.get(tracks.length);
    if (same) {
      same.releases++;
      // Some releases, such as LPs, often don't give lengths
      if (lengthsIn(same.tracks) < lengthsIn(tracks)) same.tracks = tracks;
    } else editions.set(tracks.length, { releases: 1, tracks });
  }
  const dates = releases.flatMap(({ date }) => date || []).toSorted();
  return {
    ...candidate,
    // Searching by song often leaves the date out
    released: candidate.released || (dates[0] ?? ""),
    editions: [...editions.values()].toSorted(
      (a, b) => b.releases - a.releases || a.tracks.length - b.tracks.length,
    ),
  };
}

function lengthsIn(tracks: Track[]): number {
  return tracks.filter(({ length }) => length !== null).length;
}

function tracksOf({ editions }: FoundAlbum): Set<string> {
  return new Set(
    editions.flatMap(({ tracks }) => tracks.map((t) => trackKey(t.title))),
  );
}

function toCandidate(group: ReleaseGroup, released = ""): Candidate {
  const { id, title } = group;
  const types = [
    group["primary-type"] ?? "Other",
    ...(group["secondary-types"] ?? []),
  ];
  return { id, title, types, released };
}

function isBy(group: FoundGroup, artist: string): boolean {
  const credit = group["artist-credit"]
    .map(({ name, joinphrase = "" }) => name + joinphrase)
    .join("");
  return matchKey(credit).includes(matchKey(artist));
}

function isSameTitle(a: string, b: string): boolean {
  return titleKey(a) === titleKey(b);
}

/** A title for matching, without "EP". */
export function titleKey(title: string): string {
  return matchKey(withoutEp(title).replace(/×/g, "x"));
}

/** Spotify puts "EP" in titles, as in "Sundials - EP", and MusicBrainz doesn't. */
function withoutEp(title: string): string {
  return title.replace(/\s*(?:-\s*|[([])?\bEP\b[)\]]?\s*$/i, "") || title;
}

function quote(text: string): string {
  return `"${text.replace(/["\\]/g, "\\$&")}"`;
}
