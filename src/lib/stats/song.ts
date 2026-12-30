import type { History, Stream } from "../history.ts";
import { streamsIn, type Period } from "./period.ts";
import { series, type Bucket } from "./series.ts";
import { topSongs } from "./top.ts";

/** Where a song comes among all the songs played in some time. */
export interface SongStanding {
  plays: number;
  ms: number;
  rank: number | null; // as in topSongs, or null if it had no plays
}

export interface SongYear extends SongStanding {
  year: string;
}

export interface SongStats extends SongStanding {
  /** Its rank among the songs by its artist. */
  artistRank: number | null;
  /** Its share of the plays of its artist, from 0 to 1. */
  artistShare: number;
  months: Bucket[];
  years: SongYear[]; // those with any listening
}

/** One song's listening in `period`, and how it compares with the rest. */
export function songStats(
  history: History,
  period: Period,
  song: number,
): SongStats {
  const streams = streamsIn(history, period);
  const own = streams.filter((s) => s.song === song);
  const { artist } = history.songs[song];
  const byArtist = topSongs(streams.filter((s) => s.artist === artist));
  const artistPlays = byArtist.reduce((sum, s) => sum + s.plays, 0);

  const byYear = new Map<string, Stream[]>();
  for (const s of streams) {
    const year = s.day.slice(0, 4);
    const inYear = byYear.get(year);
    if (inYear) inYear.push(s);
    else byYear.set(year, [s]);
  }

  const overall = standing(streams, song);
  return {
    ...overall,
    artistRank: rankIn(byArtist, song),
    artistShare: artistPlays > 0 ? overall.plays / artistPlays : 0,
    months: series(own, period, "month", history.missingDays),
    years: [...byYear].map(([year, inYear]) => ({
      year,
      ...standing(inYear, song),
    })),
  };
}

function standing(streams: Stream[], song: number): SongStanding {
  const top = topSongs(streams);
  return {
    plays: top.find((s) => s.song === song)?.plays ?? 0,
    ms: streams.reduce((sum, s) => (s.song === song ? sum + s.ms : sum), 0),
    rank: rankIn(top, song),
  };
}

/** Its place in the list, so pages agree with the top songs they link from. */
function rankIn(top: { song: number }[], song: number): number | null {
  const i = top.findIndex((s) => s.song === song);
  return i < 0 ? null : i + 1;
}
