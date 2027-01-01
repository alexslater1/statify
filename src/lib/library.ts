import { buildHistory, type History } from "./history.ts";
import type { Export, Range } from "./spotify/exports.ts";
import { findGaps, mergeExports, type Overlap } from "./spotify/merge.ts";
import { findAlbumListens, type AlbumListen } from "./stats/albums.ts";
import { wholeHistory, type Period } from "./stats/period.ts";

/** All the user's exports as one listening history, which every page shares. */
export interface Library {
  overlaps: Overlap[];
  gaps: Range[];
  history: History;
  albumListens: AlbumListen[]; // see findAlbumListens
  /** null when there's no listening in the exports. */
  period: Period | null;
}

export function buildLibrary(exports: Export[]): Library {
  const { records, overlaps } = mergeExports(exports);
  const gaps = findGaps(exports);
  const history = buildHistory(records, gaps);
  const period = history.streams.length > 0 ? wholeHistory(history) : null;
  const albumListens = findAlbumListens(history);
  return { overlaps, gaps, history, albumListens, period };
}
