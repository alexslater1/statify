import { isPlay, type History, type Stream } from "../history.ts";
import { topAlbums, type AlbumListen, type AlbumTotal } from "./albums.ts";
import { inPeriod, streamsIn, type Period } from "./period.ts";
import { series, type Bucket } from "./series.ts";
import { count, topSongs, type SongTotal } from "./top.ts";

/** Where an artist comes among all the artists played in some time. */
export interface Standing {
  ms: number;
  rank: number | null; // by listening time, or null if they weren't played
  share: number; // of all listening, from 0 to 1
}

export interface ArtistYear extends Standing {
  year: string;
}

export interface ArtistMonth extends Bucket {
  share: number; // of that month's listening, from 0 to 1
  topSongs: SongTotal[]; // up to 3, by plays
}

export interface ArtistStats extends Standing {
  plays: number;
  /** Months they were the most listened to, out of those with listening. */
  monthsAtTop: number;
  monthsListened: number;
  months: ArtistMonth[];
  years: ArtistYear[]; // those with any listening
  topSongs: SongTotal[];
}

/** One artist's listening in `period`, and how it compares with the rest. */
export function artistStats(
  history: History,
  period: Period,
  artist: number,
): ArtistStats {
  const streams = streamsIn(history, period);
  const own = streams.filter((s) => s.artist === artist);

  // Every artist's listening time overall, and in each year and month
  const all = new Map<number, number>();
  const byYear = new Map<string, Map<number, number>>();
  const byMonth = new Map<string, Map<number, number>>();
  for (const s of streams) {
    count(all, s.artist, s.ms);
    count(inner(byYear, s.day.slice(0, 4)), s.artist, s.ms);
    count(inner(byMonth, s.day.slice(0, 7)), s.artist, s.ms);
  }

  const ownByMonth = new Map<string, Stream[]>();
  for (const s of own) {
    const month = s.day.slice(0, 7);
    const inMonth = ownByMonth.get(month);
    if (inMonth) inMonth.push(s);
    else ownByMonth.set(month, [s]);
  }

  const months = [...byMonth.values()].map((ms) => standing(ms, artist));
  return {
    ...standing(all, artist),
    plays: own.filter(isPlay).length,
    monthsAtTop: months.filter((m) => m.rank === 1).length,
    monthsListened: months.length,
    months: series(own, period, "month", history.missingDays).map((m) => ({
      ...m,
      share: standing(byMonth.get(m.key) ?? new Map(), artist).share,
      topSongs: topSongs(ownByMonth.get(m.key) ?? [], 3),
    })),
    years: [...byYear].map(([year, ms]) => ({ year, ...standing(ms, artist) })),
    topSongs: topSongs(own),
  };
}

/**
 * One artist's albums by how many times they were listened to in full in
 * `period`. `all` is from findAlbumListens.
 */
export function artistAlbums(
  { albums }: History,
  all: AlbumListen[],
  period: Period,
  artist: number,
): AlbumTotal[] {
  return topAlbums(
    all.filter(
      (l) => albums[l.album].artist === artist && inPeriod(l.day, period),
    ),
  );
}

/** `artist`'s place in `totals`, each artist's listening time. */
function standing(totals: Map<number, number>, artist: number): Standing {
  const ms = totals.get(artist) ?? 0;
  let total = 0;
  let ahead = 0;
  for (const other of totals.values()) {
    total += other;
    if (other > ms) ahead++;
  }
  return {
    ms,
    rank: ms > 0 ? ahead + 1 : null,
    share: total > 0 ? ms / total : 0,
  };
}

function inner<K>(maps: Map<K, Map<number, number>>, key: K) {
  let map = maps.get(key);
  if (!map) maps.set(key, (map = new Map()));
  return map;
}
