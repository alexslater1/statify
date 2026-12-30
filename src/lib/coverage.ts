// What the page says about how well the exports cover the listening

import { formatLocal, toLocal } from "./dates.ts";
import {
  countOf,
  formatEndTimes,
  formatLength,
  formatList,
  formatMinute,
  formatNumber,
} from "./format.ts";
import type { Export, Range } from "./spotify/exports.ts";
import { countsDisagree, type Overlap } from "./spotify/merge.ts";

/** Where two exports overlap, and which is used. */
export function overlapNote(o: Overlap): string {
  return `${formatEndTimes(o.from, o.to)} is in two exports, with ${streamsIn(o)}. ${whichUsed(o)} there.`;
}

/**
 * Anything that leaves the stats incomplete: stretches no export covers,
 * files missing from an export, and overlaps where exports disagree.
 * `exports` are in the order to mention them.
 */
export function dataProblems(
  exports: Export[],
  overlaps: Overlap[],
  gaps: Range[],
): string[] {
  return [
    ...gaps.map(gapProblem),
    ...exports.filter((ex) => ex.missingFiles.length > 0).map(missingProblem),
    ...overlaps.filter(countsDisagree).map(disagreeProblem),
  ];
}

function gapProblem({ from, to }: Range): string {
  const start = toLocal(from);
  const end = toLocal(to);
  return `No export covers ${formatMinute(formatLocal(start))} to ${formatMinute(formatLocal(end))} (${formatLength(end.time - start.time)}), so anything you played then is missing from every stat.`;
}

function missingProblem(ex: Export): string {
  return `${ex.name} is missing ${formatList(ex.missingFiles)}.`;
}

function disagreeProblem(o: Overlap): string {
  return `Two exports disagree about ${formatEndTimes(o.from, o.to)}, with ${streamsIn(o)}, so one may be incomplete. ${whichUsed(o)}.`;
}

function streamsIn({ usedCount, unusedCount, reason }: Overlap): string {
  if (usedCount === unusedCount)
    return `${countOf(usedCount, "stream")} in each`;
  const [unused, used] =
    reason === "extended"
      ? ["account data", "extended history"]
      : ["older", "newer"];
  return `${countOf(unusedCount, "stream")} in the ${unused} and ${formatNumber(usedCount)} in the ${used}`;
}

function whichUsed({ reason }: Overlap): string {
  return reason === "extended"
    ? "The extended history is used"
    : "The newer one is used";
}
