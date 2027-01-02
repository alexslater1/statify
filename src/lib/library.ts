import { buildHistory, type History } from "./history.ts";
import type { RealAlbums } from "./realAlbums.ts";
import type { Export, Range } from "./spotify/exports.ts";
import { findGaps, mergeExports, type Overlap } from "./spotify/merge.ts";
import { findAlbumListens, type AlbumListen } from "./stats/albums.ts";
import { findEps } from "./stats/eps.ts";
import { wholeHistory, type Period } from "./stats/period.ts";

/** All the user's exports as one listening history, which every page shares. */
export interface Library {
  overlaps: Overlap[];
  gaps: Range[];
  history: History;
  albumListens: AlbumListen[]; // see findAlbumListens; not EPs
  epListens: AlbumListen[]; // the same, for EPs
  eps: Set<number>; // the IDs of the albums that are EPs; see findEps
  /** null when there's no listening in the exports. */
  period: Period | null;
}

export function buildLibrary(exports: Export[], real?: RealAlbums): Library {
  const { records, overlaps } = mergeExports(exports);
  const gaps = findGaps(exports);
  const history = buildHistory(records, gaps, real);
  const period = history.streams.length > 0 ? wholeHistory(history) : null;
  const eps = findEps(history);
  const listens = findAlbumListens(history, eps);
  return {
    overlaps,
    gaps,
    history,
    albumListens: listens.filter((l) => !eps.has(l.album)),
    epListens: listens.filter((l) => eps.has(l.album)),
    eps,
    period,
  };
}
