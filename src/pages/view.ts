import type { ReactNode } from "react";
import type { Library } from "../lib/library.ts";
import type { Period } from "../lib/stats/period.ts";

/** What every page of stats gets. */
export interface View {
  library: Library;
  /** The dates chosen, for links to carry on to the next page. */
  dates: Period | null;
  /** The part of the history to show, or null if the dates are outside it. */
  period: Period | null;
  /** The control that changes them. */
  dateFilter: ReactNode;
}
