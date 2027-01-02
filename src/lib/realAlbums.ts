import type { Album, Artist, Song, Stream } from "./history.ts";
import { isOtherRecording, matchKey, songTitle, stemKey } from "./names.ts";

/** What's really on an album, which scripts/albums.ts looks up. */
export interface RealAlbum {
  title: string;
  /** Album, EP or Single, then any others, such as Live or Compilation. */
  types: string[];
  /** The titles on each edition, in order, the most common edition first. */
  tracklists: string[][];
}

/** The real albums behind those in the exports, which don't say what's on them. */
export interface RealAlbums {
  /** By realAlbumKey. */
  known: Map<string, RealAlbum>;
  /** Albums the exports don't name, with their artist as a matchKey. */
  added: { artist: string; album: RealAlbum }[];
}

/** As text, to keep in the database. */
export function writeRealAlbums({ known, added }: RealAlbums): string {
  return JSON.stringify({ known: [...known], added });
}

export function readRealAlbums(text: string): RealAlbums {
  const { known, added } = JSON.parse(text) as {
    known: [string, RealAlbum][];
    added: RealAlbums["added"];
  };
  return { known: new Map(known), added };
}

export function realAlbumKey(artistKey: string, albumKey: string): string {
  return `${artistKey}/${albumKey}`;
}

/** What's really on an album, in terms of the songs in the history. */
export interface RealTracks {
  types: string[];
  /**
   * The songs on each edition, in order, the most common first. Tracks that
   * have never been played have IDs below 0.
   */
  tracklists: Set<number>[];
  /** Other recordings of a track, such as a new mix, by the song they count as. */
  sameAs: Map<number, number>;
}

// "Ash, Pt. 2", "Ash (Part 2)" or "Ash - Part 2"
const PART = /\s*(?:-\s*|[([])?\b(?:part|pt)\b\.?\s*(\w+)[)\]]?/gi;
// A new version of the whole album, as in "Ash - 2019 Mix" or "2019 Digital
// Master"
const NEW_MIX = /\s*(?:-\s*|[([])\d{4}\s+(?:\w+\s+)?(?:mix|master)[)\]]?$/i;

const withPart = (title: string) => title.replace(PART, " part $1");

/** A track's title for matching, without tags such as "Live" or "feat. X". */
export function trackKey(title: string): string {
  return stemKey(withPart(title));
}

/**
 * How alike two titles have to be to be the same song spelled differently. In
 * 1,600 albums, every pair this close that didn't match exactly was one song.
 */
const ALIKE = 0.75;

const NUMBERS = new Map(
  ["one first", "two second", "three third", "four fourth", "five fifth"]
    .concat(["six sixth", "seven seventh", "eight eighth", "nine ninth"])
    .flatMap((words, i) =>
      words.split(" ").map((word): [string, string] => [word, `${i + 1}`]),
    ),
);

/** A title for likeness, with "Fourth", "4th" and "Four" all as "4". */
function looseKey(title: string): string {
  return matchKey(
    title
      .replace(/\s(?:feat\.?|featuring)\s.*$/i, "")
      .replace(/&/g, " and ")
      .replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, "$1")
      .replace(/\p{L}+/gu, (word) => NUMBERS.get(word.toLowerCase()) ?? word),
  );
}

/** How alike two looseKeys are, from 0 to 1. */
function likeness(a: string, b: string): number {
  // "Lanterns 1" and "Lanterns 2" are close, but not the same song
  if (a.replace(/\D/g, "") !== b.replace(/\D/g, "")) return 0;
  // The fewest letters to add, remove or change to get from one to the other
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) {
      const changed = row[j] + (a[i] === b[j] ? 0 : 1);
      next.push(Math.min(changed, row[j + 1] + 1, next[j] + 1));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

/** The same, but a live version or a demo doesn't match the original. */
function recordingKey(title: string): string {
  return matchKey(songTitle(withPart(title)).replace(NEW_MIX, ""));
}

/**
 * Gives each album what's really on it, where that's known, and adds those the
 * exports don't name. A song with no album goes on the one it's really on.
 * Changes `streams` and `albums`.
 */
export function addRealAlbums(
  streams: Stream[],
  artists: Artist[],
  songs: Song[],
  albums: Album[],
  { known, added }: RealAlbums,
): void {
  const songsBy = artists.map((): Song[] => []);
  for (const song of songs) songsBy[song.artist].push(song);

  const playedFrom = albums.map(() => new Set<number>());
  for (const s of streams)
    if (s.album !== null) playedFrom[s.album].add(s.song);
  for (const album of albums) {
    const key = realAlbumKey(artists[album.artist].key, album.key);
    const real = known.get(key);
    if (real) {
      album.real = realTracks(
        real,
        songsBy[album.artist],
        playedFrom[album.id],
      );
    }
  }
  const artistIds = new Map(artists.map(({ key, id }) => [key, id]));
  for (const { artist: artistKey, album: real } of added) {
    const artist = artistIds.get(artistKey);
    if (artist === undefined) continue;
    const key = matchKey(real.title);
    let album = albums.find((a) => a.artist === artist && a.key === key);
    if (!album) {
      album = { id: albums.length, key, title: real.title, artist };
      albums.push(album);
    }
    album.real ??= realTracks(real, songsBy[artist], playedFrom[album.id]);
  }

  // Studio albums first, as a song is usually from one of those
  const homes = new Map<number, number>();
  for (const { id, real } of albums.toSorted(
    (a, b) => (a.real?.types.length ?? 0) - (b.real?.types.length ?? 0),
  )) {
    if (!real) continue;
    for (const song of songsOn(real)) {
      if (!homes.has(song)) homes.set(song, id);
    }
  }
  // Account data is worked out later, going by the songs around it
  for (const s of streams) {
    if (s.album === null && !s.guessed) s.album = homes.get(s.song) ?? null;
  }
}

/** Every song that's on an album, or counts as one that is. */
export function songsOn({ tracklists, sameAs }: RealTracks): Set<number> {
  const on = new Set(tracklists.flatMap((tracks) => [...tracks]));
  for (const song of sameAs.keys()) on.add(song);
  return new Set([...on].filter((song) => song >= 0));
}

function realTracks(
  { types, tracklists }: RealAlbum,
  songs: Song[],
  played = new Set<number>(), // from this album
): RealTracks {
  const byRecording = new Map<string, number[]>();
  const byTrack = new Map<string, number[]>();
  for (const { id, title } of songs) {
    for (const [ids, key] of [
      [byRecording, recordingKey(title)],
      [byTrack, trackKey(title)],
    ] as const) {
      ids.set(key, [...(ids.get(key) ?? []), id]);
    }
  }

  const sameAs = new Map<number, number>();
  const idOf = respelled(tracklists.flat(), songs, played); // by recordingKey
  let unplayed = 0;
  const find = (title: string) => {
    const key = recordingKey(title);
    let id = idOf.get(key);
    if (id === undefined) {
      const same = byRecording.get(key) ?? [];
      // Another version will do if that's the one that's been played from this
      // album. On a live album, it's the right one.
      const versions = (byTrack.get(trackKey(title)) ?? []).filter((song) =>
        played.has(song),
      );
      const original =
        !types.includes("Live") && same.some((song) => played.has(song));
      const [song, ...others] = original
        ? same
        : new Set([...versions, ...same]);
      id = song ?? --unplayed;
      idOf.set(key, id);
      for (const other of others) sameAs.set(other, id);
    }
    return id;
  };

  return {
    types,
    tracklists: tracklists.map((titles) => new Set(titles.map(find))),
    sameAs,
  };
}

/**
 * Songs played from an album that are on it with another spelling, such as
 * "Fourth Lantern" and "4th Lantern", by the recordingKey of the real title.
 * Only for titles and songs with no exact match.
 */
function respelled(
  titles: string[],
  songs: Song[],
  played: Set<number>,
): Map<string, number> {
  const found = new Map<string, number>();
  const real = new Set(titles.map(trackKey));
  const own = songs.filter(({ id }) => played.has(id));
  const ownKeys = new Set(own.map(({ title }) => trackKey(title)));
  const left = own.filter(
    ({ title }) => !real.has(trackKey(title)) && !isOtherRecording(title),
  );
  if (left.length === 0) return found;

  const pairs = [...new Map(titles.map((t) => [recordingKey(t), t]))]
    .filter(([, title]) => !ownKeys.has(trackKey(title)))
    .flatMap(([key, title]) => {
      const loose = looseKey(title);
      return left.map((song) => ({
        key,
        song: song.id,
        alike: likeness(loose, looseKey(song.title)),
      }));
    })
    .filter(({ alike }) => alike >= ALIKE)
    .toSorted((a, b) => b.alike - a.alike);
  const used = new Set<number>();
  for (const { key, song } of pairs) {
    if (found.has(key) || used.has(song)) continue;
    found.set(key, song);
    used.add(song);
  }
  return found;
}
