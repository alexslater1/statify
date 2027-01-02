import { addDays, formatLocal, toLocal } from "./dates.ts";
import { guessAlbums } from "./guess.ts";
import { albumTitle, isNamedAlbum, matchKey, songTitle } from "./names.ts";
import { foldSingles } from "./singles.ts";
import {
  addRealAlbums,
  type RealAlbums,
  type RealTracks,
} from "./realAlbums.ts";
import type { Range } from "./spotify/exports.ts";
import type { StreamRecord } from "./spotify/files.ts";
import { hasKnownArtist } from "./spotify/merge.ts";

export interface Artist {
  id: number;
  key: string; // see matchKey
  name: string; // the newest spelling
}

export interface Song {
  id: number;
  key: string; // see matchKey; only unique for one artist
  title: string; // the newest spelling, without tags like "Remastered"
  artist: number;
}

export interface Album {
  id: number;
  key: string; // see matchKey; only unique for one artist
  title: string; // the newest spelling, without tags like "Deluxe Edition"
  artist: number;
  real?: RealTracks; // if it's known what's on it
}

export interface Stream {
  time: number; // when it ended, in milliseconds since 1970
  day: string; // local "YYYY-MM-DD"
  hour: number; // local
  artist: number;
  song: number;
  ms: number; // how long it played
  /**
   * null if the export doesn't say, or if it's a single that isn't on an album
   * (see foldSingles).
   */
  album: number | null;
  /** Which edition of the album, with an ID no other album's shares. */
  edition: number | null;
  shuffle: boolean | null; // null if the export doesn't say
  /**
   * Whether it's from account data, which doesn't say the album or shuffle, so
   * they're worked out from the rest of the history (see guessAlbums).
   */
  guessed: boolean;
}

/** Spotify counts a stream as a play once it passes 30 seconds. */
export const PLAY_MS = 30_000;

export function isPlay(stream: Stream): boolean {
  return stream.ms >= PLAY_MS;
}

export interface History {
  streams: Stream[]; // oldest first
  artists: Artist[]; // indexed by ID
  songs: Song[]; // indexed by ID
  albums: Album[]; // and EPs, but not singles; indexed by ID
  /** Stretches no export covers, as local "YYYY-MM-DD HH:MM". */
  gaps: Range[];
  /** Local days wholly inside a gap: "no data", not "no listening". */
  missingDays: string[];
}

/**
 * Turns merged streams into a history: unknown artists dropped, times in local
 * time, and each song, album and artist matched across spellings and given an
 * ID. Songs and albums by different artists never match, even with the same
 * title. Singles count as part of the album they're on. `gaps` are from
 * findGaps, and `real` is what's known about the albums.
 */
export function buildHistory(
  records: StreamRecord[],
  gaps: Range[],
  real?: RealAlbums,
): History {
  const artists: Artist[] = [];
  const songs: Song[] = [];
  const albums: Album[] = [];
  const artistIds = new Map<string, number>();
  const songIds = new Map<string, number>(); // by artist ID and song key
  const albumIds = new Map<string, number>(); // by artist ID and album key
  const editionIds = new Map<string, number>(); // the same, for its full title
  const notSingles = new Set<number>(); // album IDs
  const streams: Stream[] = [];

  const sorted = records
    .filter(hasKnownArtist)
    .sort((a, b) =>
      a.endTime < b.endTime ? -1 : a.endTime > b.endTime ? 1 : 0,
    );
  // Names repeat far more than they vary, so each is matched once
  const artistKeys = new Map<string, string>();
  const titles = new Map<string, { title: string; songKey: string }>();
  const albumTitles = new Map<
    string,
    { title: string; albumKey: string; editionKey: string }
  >();
  for (const r of sorted) {
    // Oldest first, so the newest spelling of each name wins
    let artistKey = artistKeys.get(r.artistName);
    if (artistKey === undefined) {
      artistKeys.set(r.artistName, (artistKey = matchKey(r.artistName)));
    }
    let artist = artistIds.get(artistKey);
    if (artist === undefined) {
      artist = artists.length;
      artistIds.set(artistKey, artist);
      artists.push({ id: artist, key: artistKey, name: r.artistName });
    }
    artists[artist].name = r.artistName;

    let named = titles.get(r.trackName);
    if (!named) {
      const title = songTitle(r.trackName);
      titles.set(r.trackName, (named = { title, songKey: matchKey(title) }));
    }
    const { title, songKey } = named;
    let song = songIds.get(`${artist} ${songKey}`);
    if (song === undefined) {
      song = songs.length;
      songIds.set(`${artist} ${songKey}`, song);
      songs.push({ id: song, key: songKey, title, artist });
    }
    songs[song].title = title;

    let album: number | null = null;
    let edition: number | null = null;
    if (r.album) {
      let named = albumTitles.get(r.album);
      if (!named) {
        const title = albumTitle(r.album);
        named = {
          title,
          albumKey: matchKey(title),
          editionKey: matchKey(r.album),
        };
        albumTitles.set(r.album, named);
      }
      const { title, albumKey, editionKey } = named;
      album = albumIds.get(`${artist} ${albumKey}`) ?? albums.length;
      if (album === albums.length) {
        albumIds.set(`${artist} ${albumKey}`, album);
        albums.push({ id: album, key: albumKey, title, artist });
      }
      albums[album].title = title;
      if (isNamedAlbum(r.album)) notSingles.add(album);
      edition = editionIds.get(`${artist} ${editionKey}`) ?? editionIds.size;
      editionIds.set(`${artist} ${editionKey}`, edition);
    }

    const { time, day, hour } = toLocal(r.endTime);
    streams.push({
      time,
      day,
      hour,
      artist,
      song,
      ms: r.msPlayed,
      album,
      edition,
      shuffle: r.shuffle ?? null,
      guessed: r.album === undefined,
    });
  }

  const kept = foldSingles(streams, songs, albums, notSingles);
  if (real) addRealAlbums(streams, artists, songs, kept, real);
  guessAlbums(streams, kept);

  const localGaps = gaps.map(({ from, to }) => ({
    from: formatLocal(toLocal(from)),
    to: formatLocal(toLocal(to)),
  }));
  const missingDays: string[] = [];
  for (const { from, to } of localGaps) {
    const last = to.slice(0, 10);
    for (
      let day = addDays(from.slice(0, 10), 1);
      day < last;
      day = addDays(day, 1)
    ) {
      missingDays.push(day);
    }
  }

  return {
    streams,
    artists,
    songs,
    albums: kept,
    gaps: localGaps,
    missingDays: [...new Set(missingDays)].sort(),
  };
}
