import { isPlay, type History } from "../history.ts";
import { albumListening, topAlbums, type AlbumListen } from "./albums.ts";
import { streamsIn, type Period } from "./period.ts";
import { series, type Bucket } from "./series.ts";
import { count, topKey, topSongs, type SongTotal } from "./top.ts";

export interface AlbumMonth extends Bucket {
  listens: AlbumListen[];
}

export interface AlbumStats {
  ms: number;
  plays: number;
  listens: AlbumListen[];
  rank: number | null; // as in topAlbums, or null if it had no listens
  months: AlbumMonth[];
  topSongs: SongTotal[];
}

/** One album's listening in `period`. `all` is from findAlbumListens. */
export function albumStats(
  history: History,
  all: AlbumListen[],
  period: Period,
  album: number,
): AlbumStats {
  const own = streamsIn(history, period).filter((s) => s.album === album);
  const everyListen = albumListening(all, history, period).listens;
  const listens = everyListen.filter((l) => l.album === album);
  const place = topAlbums(everyListen).findIndex((a) => a.album === album);
  return {
    ms: own.reduce((sum, s) => sum + s.ms, 0),
    plays: own.filter(isPlay).length,
    listens,
    rank: place < 0 ? null : place + 1,
    months: series(own, period, "month", history.missingDays).map((m) => ({
      ...m,
      listens: listens.filter((l) => l.day.startsWith(m.key)),
    })),
    topSongs: topSongs(own),
  };
}

/** The album a song has been played from most, or null if no export says. */
export function albumOf({ streams }: History, song: number): number | null {
  const albums = new Map<number, number>();
  for (const s of streams) {
    if (s.song === song && s.album !== null) count(albums, s.album);
  }
  return topKey(albums);
}
