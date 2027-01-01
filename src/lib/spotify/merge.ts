import type { Export, Range } from "./exports.ts";
import type { StreamRecord } from "./files.ts";

/**
 * A stretch two exports both cover, and how many streams each has in it,
 * leaving out unknown artists.
 */
export interface Overlap extends Range {
  used: string; // the export whose streams are used there
  unused: string;
  usedCount: number;
  unusedCount: number;
  /**
   * Why `used` won: it's extended streaming history and `unused` isn't, or
   * else it runs later.
   */
  reason: "extended" | "newer";
}

/**
 * Combines exports into one list of streams.
 *
 * Each account data export covers roughly the year before it was requested,
 * so consecutive ones overlap, and Spotify renames tracks between exports, so
 * dropping exact duplicates would still double-count. Instead, wherever
 * exports overlap, one wins, and the others only fill in what it doesn't
 * cover. Extended streaming history wins over account data, since it also has
 * music videos and comes from the same full record, and otherwise the export
 * that runs latest wins.
 */
export function mergeExports(exports: Export[]): {
  records: StreamRecord[];
  overlaps: Overlap[];
} {
  const records: StreamRecord[] = [];
  const overlaps: Overlap[] = [];
  const used: Export[] = [];
  // The sort is stable, so exports that tie keep their folder order
  const order = [...exports].sort(
    (a, b) => Number(b.extended) - Number(a.extended) || compare(b.to, a.to),
  );
  for (const ex of order) {
    for (const [i, winner] of used.entries()) {
      const from = ex.from > winner.from ? ex.from : winner.from;
      const to = ex.to < winner.to ? ex.to : winner.to;
      // Leave out stretches an export ahead of both already covers
      if (from > to || used.slice(0, i).some((u) => coversAll(u, from, to))) {
        continue;
      }
      overlaps.push({
        used: winner.name,
        unused: ex.name,
        from,
        to,
        usedCount: countBetween(winner.records, from, to),
        unusedCount: countBetween(ex.records, from, to),
        reason: winner.extended && !ex.extended ? "extended" : "newer",
      });
    }
    for (const r of ex.records) {
      if (!used.some((u) => covers(u, r.endTime))) records.push(r);
    }
    used.push(ex);
  }
  return { records, overlaps };
}

/**
 * Whether a stream says who it's by. Account data lists some streams as
 * "Unknown Artist", which extended history leaves out.
 */
export function hasKnownArtist({ artistName }: StreamRecord): boolean {
  return artistName !== "Unknown Artist";
}

/**
 * Whether two exports disagree about an overlap by more than 10 streams or 2%,
 * which suggests one of them is incomplete.
 */
export function countsDisagree({ usedCount, unusedCount }: Overlap): boolean {
  return (
    Math.abs(usedCount - unusedCount) >
    Math.max(10, 0.02 * Math.max(usedCount, unusedCount))
  );
}

/**
 * Stretches between the first and last stream that no export covers, from the
 * last endTime covered to the next.
 */
export function findGaps(exports: Export[]): Range[] {
  const spans = exports
    .flatMap((ex) => ex.spans)
    .sort((a, b) => compare(a.from, b.from) || compare(a.to, b.to));
  if (spans.length === 0) return [];
  const gaps: Range[] = [];
  let reach = spans[0].to;
  for (const { from, to } of spans.slice(1)) {
    if (from > reach) gaps.push({ from: reach, to: from });
    if (to > reach) reach = to;
  }
  return gaps;
}

function covers(ex: Export, endTime: string): boolean {
  return ex.spans.some((s) => s.from <= endTime && endTime <= s.to);
}

function coversAll(ex: Export, from: string, to: string): boolean {
  return ex.spans.some((s) => s.from <= from && to <= s.to);
}

function countBetween(records: StreamRecord[], from: string, to: string) {
  return records.filter(
    (r) => from <= r.endTime && r.endTime <= to && hasKnownArtist(r),
  ).length;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
