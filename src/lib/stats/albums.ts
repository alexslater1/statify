import { isPlay, type Album, type History, type Stream } from "../history.ts";
import { isOtherRecording } from "../names.ts";
import { EP_TRACKS } from "./eps.ts";
import { inPeriod, streamsIn, type Period } from "./period.ts";

// What counts as listening to an album, allowing for a track or two missed and
// a song or two played in the middle.

/** How much of the album has to be heard. */
const HEARD = 0.8;
/** How many other songs in a row can come between two of its tracks. */
const MAX_OTHERS = 2;
/** How long a pause can be before it's another sitting. */
const MAX_PAUSE = 30 * 60_000;
/** The same, if it's the same album before and after. */
const MAX_ALBUM_PAUSE = 2 * 60 * 60_000;
/**
 * How much can be on shuffle, in case it's only turned off after starting. It
 * can be more if enough of the album is heard with it off.
 */
const MAX_SHUFFLED = 0.2;
/** Albums with fewer have hardly been played. EPs can have fewer. */
const MIN_TRACKS = 5;
/** The same when it's known what's on it, as some have a few long tracks. */
const MIN_REAL_TRACKS = 3;
/**
 * How many songs make a whole album, however long its longest edition is. With
 * fewer, it could be an album that's only been played part of the way through.
 */
const WHOLE_TRACKS = 10;
/** How many sittings that end in the same place show it's the album's end. */
const SURE_SITTINGS = 3;
/** How much of two sittings' songs have to be in both for them to match. */
const SAME_TRACKS = 0.9;

/** One time an album or EP was listened to. */
export interface AlbumListen {
  album: number;
  day: string; // when it started, local "YYYY-MM-DD"
  streams: Stream[]; // the plays of its tracks
  /**
   * The songs on the edition it's counted against. Ones that have never been
   * played have IDs below 0.
   */
  tracks: Set<number>;
  /** The songs on any edition that were played. */
  heard: Set<number>;
}

/**
 * Every time an album was listened to, in the order they started: at least 80%
 * of its tracks played in one sitting, not on shuffle.
 *
 * If it isn't known what's really on an album, its tracks are the ones that
 * have ever been played from it. Editions count as one album, and hearing any
 * edition is enough, so leaving out a deluxe edition's extra tracks is fine if
 * the standard one is in the history too. Extra tracks are often added without
 * changing the album's name, so leaving out demos and live versions is fine too,
 * and so is playing the same tracks in more than one sitting (see
 * repeatedTracks).
 *
 * EPs count too, if they're in `eps` (see findEps) or have enough tracks.
 */
export function findAlbumListens(
  { streams, songs, albums }: History,
  eps = new Set<number>(),
): AlbumListen[] {
  const plays = streams.filter(isPlay);
  const runs = albumRuns(plays);
  const extras = new Set(
    songs.filter((s) => isOtherRecording(s.title)).map((s) => s.id),
  );
  const tracklists = albumTracklists(plays, runs, extras, eps);
  return runs
    .flatMap(({ album, streams }) =>
      listensIn(
        streams,
        realTracklists(albums[album], eps) ?? tracklists.get(album)!,
        albums[album].real?.sameAs,
      ).map((listen) => ({
        album,
        day: listen.streams[0].day,
        ...listen,
      })),
    )
    .sort((a, b) => a.streams[0].time - b.streams[0].time);
}

/** What's really on an album, if that's known. */
function realTracklists(
  { id, real }: Album,
  eps: Set<number>,
): Set<number>[] | undefined {
  const min = eps.has(id) ? EP_TRACKS.min : MIN_REAL_TRACKS;
  return real?.tracklists
    .filter(({ size }) => size >= min)
    .toSorted((a, b) => b.size - a.size);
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
    if (i > 0) {
      const before = plays[i - 1];
      const resumed = s.album !== null && s.album === before.album;
      const longest = resumed ? MAX_ALBUM_PAUSE : MAX_PAUSE;
      if (s.time - s.ms - before.time > longest) open = new Map();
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
 * against, longest first. That's the longest edition, any shorter one that's
 * been played through itself, both of those without `extras`, and any in
 * repeatedTracks. Otherwise a few songs from the standard edition on a playlist
 * would look like all of it.
 */
function albumTracklists(
  plays: Stream[],
  runs: Run[],
  extras: Set<number>,
  eps: Set<number>,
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
    const editions = albums.get(album);
    // Ones only known from what's really on them have none
    if (!editions || editions.size === 1) continue;
    for (const [edition, songs] of editions) {
      const own = streams.filter((s) => s.edition === edition);
      if (!playedThrough.has(edition) && isListen(own, songs)) {
        playedThrough.add(edition);
      }
    }
  }

  const repeated = repeatedTracks(runs);
  return new Map(
    [...albums].map(([album, editions]) => {
      const longest = Math.max(...[...editions.values()].map((e) => e.size));
      const tracklists = [...editions]
        .filter(
          ([edition, { size }]) =>
            size === longest ||
            ((size >= longest / 2 || size >= WHOLE_TRACKS) &&
              playedThrough.has(edition)),
        )
        .map(([, songs]) => songs)
        .flatMap((songs) => {
          // Without the demos and live versions on a deluxe edition
          const main = new Set([...songs].filter((song) => !extras.has(song)));
          return main.size < songs.size && main.size >= WHOLE_TRACKS
            ? [songs, main]
            : [songs];
        })
        .concat(repeated.get(album) ?? [])
        .filter(
          ({ size }) => size >= (eps.has(album) ? EP_TRACKS.min : MIN_TRACKS),
        )
        .sort((a, b) => b.size - a.size);
      return [album, tracklists];
    }),
  );
}

/**
 * The sets of songs from each album that are what's usually played of it, in
 * at least two sittings that are the same give or take a track. An album can
 * have extra tracks under the same name, and this is how to tell where the main
 * part ends. Two sittings could both have stopped early, so they don't count if
 * as many others carry on.
 */
function repeatedTracks(runs: Run[]): Map<number, Set<number>[]> {
  const sittings = new Map<number, Set<number>[]>();
  for (const { album, streams } of runs) {
    const songs = new Set(streams.map((s) => s.song));
    if (songs.size < WHOLE_TRACKS || !isListen(streams, songs)) continue;
    const own = sittings.get(album);
    if (own) own.push(songs);
    else sittings.set(album, [songs]);
  }

  const repeated = new Map<number, Set<number>[]>();
  for (const [album, own] of sittings) {
    const sets = new Map<string, Set<number>>();
    own.forEach((songs, i) => {
      for (const other of own.slice(0, i)) {
        if (!sameTracks(songs, other)) continue;
        const both = [...new Set([...songs, ...other])].sort((a, b) => a - b);
        sets.set(both.join(" "), new Set(both));
      }
    });
    repeated.set(
      album,
      [...sets.values()].filter((songs) => {
        const ended = own.filter((o) => sameTracks(o, songs)).length;
        const passed = own.filter(
          (o) =>
            shared(o, songs) >= SAME_TRACKS * songs.size &&
            !sameTracks(o, songs),
        ).length;
        return ended >= SURE_SITTINGS || ended > passed;
      }),
    );
  }
  return repeated;
}

function sameTracks(a: Set<number>, b: Set<number>): boolean {
  const both = shared(a, b);
  return both >= SAME_TRACKS * (a.size + b.size - both);
}

/** How many songs are in both. */
function shared(a: Set<number>, b: Set<number>): number {
  return [...a].filter((song) => b.has(song)).length;
}

type Found = Pick<AlbumListen, "streams" | "tracks" | "heard">;

/** The listens in one run, which has more than one if the album was repeated. */
function listensIn(
  run: Stream[],
  tracklists: Set<number>[],
  sameAs?: Map<number, number>,
): Found[] {
  const songOf = (s: Stream) => sameAs?.get(s.song) ?? s.song;
  // The plays as a listen of the longest edition they cover, if they do
  const asListen = (streams: Stream[]): Found | null => {
    const tracks = tracklists.find((songs) => isListen(streams, songs, songOf));
    return tracks
      ? { streams, tracks, heard: new Set(streams.map(songOf)) }
      : null;
  };
  const listens: Found[] = [];
  let streams: Stream[] = [];
  let heard = new Set<number>();
  for (const s of run) {
    if (heard.has(songOf(s))) {
      // Going back to one song isn't starting again, unless the rest is done
      const listen = asListen(streams);
      if (listen) {
        listens.push(listen);
        streams = [];
        heard = new Set();
      }
    }
    streams.push(s);
    heard.add(songOf(s));
  }
  const last = asListen(streams);
  if (last) {
    listens.push(last);
  } else if (listens.length > 0 && !isShuffled(streams)) {
    // Not enough for another, so it's the end of the one before
    const before = listens[listens.length - 1];
    const whole = asListen([...before.streams, ...streams]);
    if (whole) listens[listens.length - 1] = whole;
  }
  return listens;
}

function isListen(
  streams: Stream[],
  tracks: Set<number>,
  songOf = (s: Stream) => s.song,
): boolean {
  const heard = new Set<number>();
  const unshuffled = new Set<number>(); // the ones heard with shuffle off
  for (const s of streams) {
    const song = songOf(s);
    if (!tracks.has(song)) continue;
    heard.add(song);
    if (s.shuffle === false) unshuffled.add(song);
  }
  const enough = HEARD * tracks.size;
  return (
    unshuffled.size >= enough || (heard.size >= enough && !isShuffled(streams))
  );
}

function isShuffled(streams: Stream[]): boolean {
  const shuffled = streams.filter((s) => s.shuffle !== false).length;
  return shuffled > MAX_SHUFFLED * streams.length;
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
