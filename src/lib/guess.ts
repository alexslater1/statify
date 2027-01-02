import { isPlay, type Album, type Stream } from "./history.ts";
import { songsOn } from "./realAlbums.ts";
import { count, topKey } from "./stats/top.ts";

/** How many streams either side can show which album a song is from. */
const NEARBY = 5;
/** Streams further apart than this say nothing about each other. */
const SAME_SITTING = 2 * 60 * 60_000;

/**
 * Works out the album and shuffle of the `guessed` streams, which are from
 * account data, as it doesn't say. The rest of the history does, so a song's
 * album is one it's been played from before, and shuffle was off if it came
 * later on the album than the track before it. Where it's known what's really on
 * an album, that decides both. Songs that haven't been played from an album
 * before, and aren't known to be on one, stay without one. Changes `streams`.
 */
export function guessAlbums(streams: Stream[], albums: Album[]): void {
  if (!streams.some((s) => s.guessed)) return;
  const known = knownAlbums(streams, albums);
  const order = albumOrder(streams, albums);

  streams.forEach((s, i) => {
    const on = s.guessed && known.get(s.song);
    if (!on) return;
    // A song can be on a few, like a compilation too. It's more likely from the
    // one the songs around it are on, or else the one it's played from most
    const scores = new Map<number, number>();
    for (const [album, editions] of on) {
      const plays = [...editions.values()].reduce((a, b) => a + b, 0);
      scores.set(album, plays / (plays + 1)); // under 1, so it only breaks ties
    }
    if (on.size > 1) {
      for (const near of streams.slice(
        Math.max(0, i - NEARBY),
        i + NEARBY + 1,
      )) {
        if (
          near.song === s.song ||
          Math.abs(near.time - s.time) > SAME_SITTING
        ) {
          continue;
        }
        for (const album of known.get(near.song)?.keys() ?? []) {
          if (scores.has(album)) count(scores, album);
        }
      }
    }
    s.album = topKey(scores)!;
    s.edition = topKey(on.get(s.album)!);
  });

  // The last play of each album so far
  const last = new Map<number, Stream>();
  for (const s of streams) {
    if (s.album === null || !isPlay(s)) continue;
    const before = last.get(s.album);
    if (s.guessed) {
      s.shuffle = !(
        before === undefined ||
        before.song === s.song ||
        s.time - s.ms - before.time > SAME_SITTING ||
        order.inOrder(s.album, before.song, s.song)
      );
    }
    last.set(s.album, s);
  }
}

/** How often each song has been played from each edition of its albums. */
function knownAlbums(
  streams: Stream[],
  albums: Album[],
): Map<number, Map<number, Map<number, number>>> {
  const known = new Map<number, Map<number, Map<number, number>>>();
  for (const { song, album, edition, guessed } of streams) {
    if (guessed || album === null || edition === null) continue;
    let on = known.get(song);
    if (!on) known.set(song, (on = new Map()));
    let editions = on.get(album);
    if (!editions) on.set(album, (editions = new Map()));
    count(editions, edition);
  }
  for (const { id, real } of albums) {
    for (const song of real ? songsOn(real) : []) {
      let on = known.get(song);
      if (!on) known.set(song, (on = new Map()));
      if (!on.has(id)) on.set(id, new Map());
    }
  }
  return known;
}

/**
 * The order of each album's tracks, from which has been played after which with
 * shuffle off. Sittings with more of the album count for more, since a few
 * songs could have been picked in any order. The real order is used if it's
 * known.
 */
function albumOrder(streams: Stream[], albums: Album[]) {
  const sittings: { album: number; songs: Set<number>; time: number }[] = [];
  const latest = new Map<number, (typeof sittings)[number]>();
  for (const s of streams) {
    if (s.guessed || s.album === null || s.shuffle !== false || !isPlay(s)) {
      continue;
    }
    let sitting = latest.get(s.album);
    if (
      !sitting ||
      sitting.songs.has(s.song) ||
      s.time - s.ms - sitting.time > SAME_SITTING
    ) {
      sitting = { album: s.album, songs: new Set(), time: s.time };
      sittings.push(sitting);
      latest.set(s.album, sitting);
    }
    sitting.songs.add(s.song);
    sitting.time = s.time;
  }

  const pairs = new Map<string, number>();
  const key = (album: number, a: number, b: number) => `${album} ${a} ${b}`;
  for (const { album, songs } of sittings) {
    const order = [...songs];
    order.forEach((b, i) => {
      for (const a of order.slice(0, i)) {
        count(pairs, key(album, a, b), songs.size ** 2);
      }
    });
  }
  return {
    inOrder(album: number, a: number, b: number): boolean {
      const { tracklists = [], sameAs } = albums[album].real ?? {};
      for (const tracks of tracklists) {
        const order = [...tracks];
        const from = order.indexOf(sameAs?.get(a) ?? a);
        const to = order.indexOf(sameAs?.get(b) ?? b);
        if (from >= 0 && to >= 0) return from < to;
      }
      return (
        (pairs.get(key(album, a, b)) ?? 0) > (pairs.get(key(album, b, a)) ?? 0)
      );
    },
  };
}
