import { ColumnChart } from "../charts/ColumnChart.tsx";
import { addDays } from "../lib/dates.ts";
import { formatMonth, MONTHS } from "../lib/format.ts";
import type { Period } from "../lib/stats/period.ts";
import type { Bucket } from "../lib/stats/series.ts";
import type { TooltipContent } from "./tooltip.ts";

interface MonthColumnsProps<M extends Bucket> {
  months: M[];
  period: Period;
  missingDays: string[];
  value(month: M, i: number): number;
  /** What the tooltip says, besides the month and how well it's covered. */
  tip(month: M, i: number): TooltipContent;
  format(value: number): string;
  /** Whether the values count things. */
  whole?: boolean;
  label: string;
}

/** A column for each month, faded where the data only partly covers it. */
export function MonthColumns<M extends Bucket>({
  months,
  period,
  missingDays,
  value,
  tip,
  ...chart
}: MonthColumnsProps<M>) {
  const missing = new Set(missingDays);
  return (
    <ColumnChart
      {...chart}
      columns={months.map((m, i) => {
        const { value: headline, lines = [] } = tip(m, i);
        return {
          value: value(m, i),
          label: MONTHS[Number(m.key.slice(5)) - 1],
          sublabel:
            i === 0 || m.key.endsWith("-01") ? m.key.slice(0, 4) : undefined,
          partial: m.partial,
          tip: noData(m, period, missing)
            ? {
                value: "No data",
                lines: [formatMonth(m.key), "None of your exports cover it"],
              }
            : {
                value: headline,
                lines: [
                  formatMonth(m.key),
                  ...lines,
                  ...(m.partial ? ["Your data only partly covers it"] : []),
                ],
              },
        };
      })}
    />
  );
}

/** Whether no export covers any of the month's days in the period. */
function noData(
  { first, last }: Bucket,
  period: Period,
  missing: Set<string>,
): boolean {
  for (
    let day = first < period.first ? period.first : first;
    day <= last && day <= period.last;
    day = addDays(day, 1)
  ) {
    if (!missing.has(day)) return false;
  }
  return true;
}
