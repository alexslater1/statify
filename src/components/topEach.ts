import { wasShowing } from "./scroll.ts";

/** Whether to show the top artists of each month or each week. */
export type Each = "month" | "week";

/** Tells the two lists apart (see useRowWindow). */
export function topEachList(each: Each): string {
  return `top-each-${each}`;
}

/** The choice when the page was left, if this is a return to it. */
export function savedEach(): Each {
  return wasShowing(topEachList("week")) ? "week" : "month";
}
