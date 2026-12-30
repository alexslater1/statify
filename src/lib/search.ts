import type { Artist, History, Song } from "./history.ts";
import { matchKey, matchWords } from "./names.ts";
import { topArtists, topSongs } from "./stats/top.ts";

/** An artist or song, with its name in the forms searches look for. */
interface Entry<T> {
  item: T;
  key: string; // see matchKey
  /** Each word after a space, like " live forever oasis". */
  words: string;
}

export interface FoundArtist {
  artist: Artist;
  ms: number;
}

export interface FoundSong {
  song: Song;
  artist: Artist;
  plays: number;
}

/** Everything that can be found, most played first. */
export interface SearchIndex {
  artists: Entry<FoundArtist>[];
  songs: Entry<FoundSong>[];
}

export interface Found {
  artists: FoundArtist[];
  songs: FoundSong[];
}

/** Gets a history ready to search, so each search is quick. */
export function buildSearchIndex({
  streams,
  artists,
  songs,
}: History): SearchIndex {
  const artistWords = artists.map((a) => spaced(a.name));
  const played = topSongs(streams);
  // Songs only ever skipped have no plays, but can still be found
  const ranked = new Set(played.map((s) => s.song));
  const skipped = songs.filter((s) => !ranked.has(s.id));
  return {
    artists: topArtists(streams).map(({ artist, ms }) => ({
      item: { artist: artists[artist], ms },
      key: artists[artist].key,
      words: artistWords[artist],
    })),
    songs: [
      ...played.map(({ song, plays }) => ({ song: songs[song], plays })),
      ...skipped.map((song) => ({ song, plays: 0 })),
    ].map(({ song, plays }) => ({
      item: { song, artist: artists[song.artist], plays },
      key: song.key,
      words: spaced(song.title) + artistWords[song.artist],
    })),
  };
}

/**
 * The artists and songs that match `query`, up to a limit of each. Exact names
 * come first, then those where each word of the query starts a word, then any
 * others containing it, with the most played first in each. A song's artist
 * counts as part of its name, so "sundial jo" finds Jo Example's "Sundial".
 */
export function search(
  index: SearchIndex,
  query: string,
  limits: { artists: number; songs: number },
): Found {
  return {
    artists: matches(index.artists, query, limits.artists),
    songs: matches(index.songs, query, limits.songs),
  };
}

function matches<T>(entries: Entry<T>[], query: string, limit: number): T[] {
  const words = matchWords(query).map((word) => ` ${word}`);
  if (words.length === 0) return [];
  const key = matchKey(query);
  const exact: T[] = [];
  const starts: T[] = [];
  const contains: T[] = [];
  for (const e of entries) {
    if (e.key === key) exact.push(e.item);
    else if (words.every((word) => e.words.includes(word))) starts.push(e.item);
    else if (e.key.includes(key)) contains.push(e.item);
  }
  return [...exact, ...starts, ...contains].slice(0, limit);
}

function spaced(name: string): string {
  return matchWords(name)
    .map((word) => ` ${word}`)
    .join("");
}
