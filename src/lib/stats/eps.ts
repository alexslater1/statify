import { isPlay, type History } from "../history.ts";
import { isNamedEp } from "../names.ts";
import { count } from "./top.ts";

// Spotify's own rule is about the same. Going by tracks alone would make EPs of
// albums with a few long ones.
/** EPs have this many tracks. With fewer, it's a single. */
export const EP_TRACKS = { min: 4, max: 6 };
/** EPs are shorter than this. */
const EP_MS = 30 * 60_000;

/**
 * The IDs of the albums that are EPs: 4 to 6 tracks and under 30 minutes, or
 * called an EP, unless it's known what they really are. Spotify doesn't say, so
 * this goes by the tracks that have been played, and an album with only a few
 * played looks like an EP.
 */
export function findEps({ streams, albums }: History): Set<number> {
  // How often each song on each album was played for each length of time
  const lengths = albums.map(() => new Map<number, Map<number, number>>());
  for (const s of streams) {
    if (s.album === null || !isPlay(s)) continue;
    let song = lengths[s.album].get(s.song);
    if (!song) lengths[s.album].set(s.song, (song = new Map()));
    count(song, s.ms);
  }
  return new Set(
    albums
      .filter(({ id, title, real }) => {
        // A single with enough tracks to count is as good as an EP
        if (real) return real.types[0] === "EP" || real.types[0] === "Single";
        if (isNamedEp(title)) return true;
        const songs = [...lengths[id].values()];
        return (
          songs.length >= EP_TRACKS.min &&
          songs.length <= EP_TRACKS.max &&
          songs.reduce((ms, song) => ms + songLength(song), 0) < EP_MS
        );
      })
      .map((a) => a.id),
  );
}

/**
 * How long a song is. Exports only say how long it played for, which is the
 * same each time it's played to the end, so it's the most common, or the
 * longest of those.
 */
export function songLength(plays: Map<number, number>): number {
  return [...plays].reduce((a, b) =>
    b[1] > a[1] || (b[1] === a[1] && b[0] > a[0]) ? b : a,
  )[0];
}
