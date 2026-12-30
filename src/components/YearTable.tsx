import { formatDay } from "../lib/format.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/year-table.css";

interface YearTableProps {
  /** Over each column after the year. */
  headings: string[];
  rows: { year: string; cells: string[] }[];
  period: Period;
}

/** A row for each year, saying which part the data covers if not all of it. */
export function YearTable({ headings, rows, period }: YearTableProps) {
  return (
    <table className="years">
      <thead>
        <tr>
          <th scope="col">Year</th>
          {headings.map((heading) => (
            <th key={heading} scope="col">
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ year, cells }) => {
          const covered = coverage(year, period);
          return (
            <tr key={year}>
              <th scope="row">
                {year}
                {covered && <span className="covered">{covered}</span>}
              </th>
              {cells.map((cell, i) => (
                <td key={headings[i]}>{cell}</td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Which part of a year the data covers, or null for all of it. */
function coverage(year: string, { first, last }: Period): string | null {
  const from = first > `${year}-01-01` ? `from ${dayInYear(first)}` : null;
  const to = last < `${year}-12-31` ? `to ${dayInYear(last)}` : null;
  return from || to ? [from, to].filter(Boolean).join(" ") : null;
}

/** "2025-11-07" as "7 Nov". */
function dayInYear(day: string): string {
  return formatDay(day).slice(0, -5);
}
