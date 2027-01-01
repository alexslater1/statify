import { wasShowing } from "./scroll.ts";

export type What = "artists" | "songs" | "albums";
export type Each = "month" | "week";

/** Tells the lists apart (see useRowWindow). */
export function topList(what: What, each: Each): string {
  return `top-${what}-${each}`;
}

/** Months or weeks, as when the page was left if this is a return to it. */
export function savedEach(what: What): Each {
  return wasShowing(topList(what, "week")) ? "week" : "month";
}
