import { isPlay, type History, type Stream } from "../history.ts";
import { inPeriod, streamsIn, type Period } from "./period.ts";

// What counts as listening to an album, allowing for a track or two missed and
// a song or two played in the middle.

/** How much of the album has to be heard. */
const HEARD = 0.8;
/** How many other songs in a row can come between two of its tracks. */
const MAX_OTHERS = 2;
/** How long a pause can be before it's another sitting. */
const MAX_PAUSE = 30 * 60_000;
/** How much can be on shuffle, in case it's only turned off after starting. */
const MAX_SHUFFLED = 0.2;
/** Singles and short EPs aren't counted as albums. */
const MIN_TRACKS = 5;

/** One time an album was listened to. */
export interface AlbumListen {
  album: number;
  day: string; // when it started, local "YYYY-MM-DD"
  streams: Stream[]; // the plays of its tracks
  /** The songs on the edition it's counted against. */
  tracks: Set<number>;
  /** The songs on any edition that were played. */
  heard: Set<number>;
}

/**
 * Every time an album was listened to, in the order they started: at least 80%
 * of its tracks played in one sitting, not on shuffle.
 *
 * Spotify doesn't say what's on an album, so its tracks are the ones that have
 * ever been played from it. Editions count as one album, and hearing any
 * edition is enough, so leaving out a deluxe edition's extra tracks is fine if
 * the standard one is in the history too.
 */
export function findAlbumListens({ streams }: History): AlbumListen[] {
  const plays = streams.filter(isPlay);
  const runs = albumRuns(plays);
  const tracklists = albumTracklists(plays, runs);
  return runs
    .flatMap(({ album, streams }) =>
      listensIn(streams, tracklists.get(album)!).map((listen) => ({
        album,
        day: listen.streams[0].day,
        ...listen,
      })),
    )
    .sort((a, b) => a.streams[0].time - b.streams[0].time);
}

interface Run {
  album: number;
  streams: Stream[];
}

/** Each stretch of plays from one album in one sitting. */
function albumRuns(plays: Stream[]): Run[] {
  const runs: Run[] = [];
  // The latest run of each album in this sitting, and where its last play was
  let open = new Map<number, { run: Run; last: number }>();
  plays.forEach((s, i) => {
    // Times are when streams ended
    if (i > 0 && s.time - s.ms - plays[i - 1].time > MAX_PAUSE) {
      open = new Map();
    }
    if (s.album === null) return;
    const current = open.get(s.album);
    if (current && i - current.last - 1 <= MAX_OTHERS) {
      current.run.streams.push(s);
      current.last = i;
    } else {
      const run = { album: s.album, streams: [s] };
      runs.push(run);
      open.set(s.album, { run, last: i });
    }
  });
  return runs;
}

/**
 * The songs on each edition of each album that a listen can be counted
 * against, longest first. That's the longest edition, and any shorter one
 * that's been played through itself. Otherwise a few songs from the standard
 * edition on a playlist would look like all of it.
 */
function albumTracklists(
  plays: Stream[],
  runs: Run[],
): Map<number, Set<number>[]> {
  const albums = new Map<number, Map<number, Set<number>>>();
  for (const { album, edition, song } of plays) {
    if (album === null || edition === null) continue;
    let editions = albums.get(album);
    if (!editions) albums.set(album, (editions = new Map()));
    const songs = editions.get(edition);
    if (songs) songs.add(song);
    else editions.set(edition, new Set([song]));
  }

  const playedThrough = new Set<number>();
  for (const { album, streams } of runs) {
    const editions = albums.get(album)!;
    if (editions.size === 1) continue;
    for (const [edition, songs] of editions) {
      const own = streams.filter((s) => s.edition === edition);
      if (!playedThrough.has(edition) && isListen(own, songs)) {
        playedThrough.add(edition);
      }
    }
  }

  return new Map(
    [...albums].map(([album, editions]) => {
      const longest = Math.max(...[...editions.values()].map((e) => e.size));
      const tracklists = [...editions]
        .filter(
          ([edition, { size }]) =>
            size === longest ||
            (size >= longest / 2 && playedThrough.has(edition)),
        )
        .map(([, songs]) => songs)
        .sort((a, b) => b.size - a.size);
      return [album, tracklists];
    }),
  );
}

type Found = Pick<AlbumListen, "streams" | "tracks" | "heard">;

/** The listens in one run, which has more than one if the album was repeated. */
function listensIn(run: Stream[], tracklists: Set<number>[]): Found[] {
  const listens: Found[] = [];
  let streams: Stream[] = [];
  let heard = new Set<number>();
  for (const s of run) {
    if (heard.has(s.song)) {
      // Going back to one song isn't starting again, unless the rest is done
      const listen = asListen(streams, tracklists);
      if (listen) {
        listens.push(listen);
        streams = [];
        heard = new Set();
      }
    }
    streams.push(s);
    heard.add(s.song);
  }
  const last = asListen(streams, tracklists);
  if (last) {
    listens.push(last);
  } else if (listens.length > 0) {
    // Not enough for another, so it's the end of the one before
    const before = listens[listens.length - 1];
    const whole = asListen([...before.streams, ...streams], tracklists);
    if (whole) listens[listens.length - 1] = whole;
  }
  return listens;
}

/** The plays as a listen of the longest edition they cover, if they do. */
function asListen(streams: Stream[], tracklists: Set<number>[]): Found | null {
  const tracks = tracklists.find((songs) => isListen(streams, songs));
  return tracks
    ? { streams, tracks, heard: new Set(streams.map((s) => s.song)) }
    : null;
}

function isListen(streams: Stream[], tracks: Set<number>): boolean {
  if (tracks.size < MIN_TRACKS) return false;
  const heard = new Set<number>();
  let shuffled = 0;
  for (const s of streams) {
    if (tracks.has(s.song)) heard.add(s.song);
    if (s.shuffle !== false) shuffled++;
  }
  return (
    heard.size >= HEARD * tracks.size &&
    shuffled <= MAX_SHUFFLED * streams.length
  );
}

export interface AlbumTotal {
  album: number;
  listens: number;
  ms: number; // in those listens
}

/** Albums by listens, most first, then by the time in them. */
export function topAlbums(listens: AlbumListen[]): AlbumTotal[] {
  const totals = new Map<number, AlbumTotal>();
  for (const { album, streams } of listens) {
    let total = totals.get(album);
    if (!total) totals.set(album, (total = { album, listens: 0, ms: 0 }));
    total.listens++;
    total.ms += time(streams);
  }
  return [...totals.values()].sort(
    (a, b) => b.listens - a.listens || b.ms - a.ms,
  );
}

/**
 * The listens in `all` that started in `period`, and how much of the period's
 * listening was in album listens, from 0 to 1.
 */
export function albumListening(
  all: AlbumListen[],
  history: History,
  period: Period,
): { listens: AlbumListen[]; share: number } {
  // A listen can run past midnight into or out of the period
  const inAlbums = all
    .flatMap((l) => l.streams)
    .filter((s) => inPeriod(s.day, period));
  const total = time(streamsIn(history, period));
  return {
    listens: all.filter((l) => inPeriod(l.day, period)),
    share: total > 0 ? time(inAlbums) / total : 0,
  };
}

function time(streams: Stream[]): number {
  return streams.reduce((sum, s) => sum + s.ms, 0);
}
