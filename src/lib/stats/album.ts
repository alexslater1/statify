import { isPlay, type History } from "../history.ts";
import { albumListening, topAlbums, type AlbumListen } from "./albums.ts";
import { streamsIn, type Period } from "./period.ts";
import { series, type Bucket } from "./series.ts";
import { count, topKey, topSongs, type SongTotal } from "./top.ts";

export interface MissedTrack {
  song: number;
  missed: number; // listens it was left out of
  of: number; // listens of an edition it's on
}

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
  /** Tracks left out of any listen, the most often left out first. */
  missed: MissedTrack[];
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
    missed: missedTracks(listens),
  };
}

function missedTracks(listens: AlbumListen[]): MissedTrack[] {
  const tracks = new Map<number, MissedTrack>();
  for (const listen of listens) {
    for (const song of listen.tracks) {
      let track = tracks.get(song);
      if (!track) tracks.set(song, (track = { song, missed: 0, of: 0 }));
      track.of++;
      if (!listen.heard.has(song)) track.missed++;
    }
  }
  return [...tracks.values()]
    .filter((t) => t.missed > 0)
    .sort((a, b) => b.missed / b.of - a.missed / a.of || b.missed - a.missed);
}

/** The album a song has been played from most, or null if no export says. */
export function albumOf({ streams }: History, song: number): number | null {
  const albums = new Map<number, number>();
  for (const s of streams) {
    if (s.song === song && s.album !== null) count(albums, s.album);
  }
  return topKey(albums);
}
