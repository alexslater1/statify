import { ColumnChart } from "../charts/ColumnChart.tsx";
import { formatMonth, MONTHS } from "../lib/format.ts";
import type { Period } from "../lib/stats/period.ts";
import { noData, type Bucket } from "../lib/stats/series.ts";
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

/** A column for each month, faded where it's only partly in the dates or data. */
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
                  ...(m.partial ? ["Only partly covered"] : []),
                ],
              },
        };
      })}
    />
  );
}
