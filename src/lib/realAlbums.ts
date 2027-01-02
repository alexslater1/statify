import type { Album, Artist, Song, Stream } from "./history.ts";
import { matchKey, songTitle, stemKey } from "./names.ts";

/** An album's real details, from MusicBrainz. Its editions share an ID. */
export interface RealAlbum {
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

/** The real albums behind those in the exports, which don't say what's on them. */
export interface RealAlbums {
  /** By realAlbumKey. */
  known: Map<string, RealAlbum>;
  /** Albums the exports don't name, with their artist as a matchKey. */
  added: { artist: string; album: RealAlbum }[];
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

/**
 * How long an edition has to be next to the most common one. Shorter ones
 * count, as the most common can have bonus tracks, but not half the album.
 */
const USUAL_LENGTH = 0.5;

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
  { types, editions }: RealAlbum,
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
  const idOf = new Map<string, number>(); // by recordingKey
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
      id = song ?? -1 - idOf.size;
      idOf.set(key, id);
      for (const other of others) sameAs.set(other, id);
    }
    return id;
  };

  const length = USUAL_LENGTH * (editions[0]?.tracks.length ?? 0);
  return {
    types,
    tracklists: editions
      .filter(({ tracks }) => tracks.length >= length)
      .map(({ tracks }) => new Set(tracks.map(({ title }) => find(title)))),
    sameAs,
  };
}
