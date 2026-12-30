import { useId, useState } from "react";
import { calendarYear, isDay, yearOf, yearsIn } from "../lib/stats/dates.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/date-filter.css";

interface DateFilterProps {
  /** The whole history, which is all there is to choose from. */
  whole: Period;
  dates: Period | null;
  onChange(dates: Period | null): void;
}

/** Chooses the dates to look at: all time, a year, or any two days. */
export function DateFilter({ whole, dates, onChange }: DateFilterProps) {
  const year = dates && yearOf(dates);
  const [picked, setCustom] = useState(false); // before any are changed
  const custom = picked || (dates !== null && year === null);
  const id = useId();
  const years = yearsIn(whole);
  if (year && !years.includes(year)) years.unshift(year); // from the address

  return (
    <div className="date-filter">
      <label className="visually-hidden" htmlFor={id}>
        Dates
      </label>
      <select
        id={id}
        value={custom ? "custom" : (year ?? "all")}
        onChange={({ target: { value } }) => {
          setCustom(value === "custom");
          if (value === "all") onChange(null);
          else if (value !== "custom") onChange(calendarYear(value));
        }}
      >
        <option value="all">All time</option>
        {years.map((y) => (
          <option key={y}>{y}</option>
        ))}
        <option value="custom">Custom dates</option>
      </select>
      {custom && (
        <CustomDates whole={whole} dates={dates} onChange={onChange} />
      )}
    </div>
  );
}

function CustomDates({ whole, dates, onChange }: DateFilterProps) {
  // What's been typed, which isn't used until both are real days
  const [first, setFirst] = useState(dates?.first ?? whole.first);
  const [last, setLast] = useState(dates?.last ?? whole.last);
  const change = (first: string, last: string) => {
    setFirst(first);
    setLast(last);
    // A year being typed goes through days like 0002-01-01 on the way
    const ready = isDay(first) && isDay(last) && first >= "1000";
    if (ready && last >= first) onChange({ first, last });
  };
  return (
    <>
      <span className="custom-dates">
        <input
          type="date"
          aria-label="From"
          min={whole.first}
          max={whole.last}
          value={first}
          onChange={(e) => change(e.target.value, last)}
        />
        <span aria-hidden="true">–</span>
        <input
          type="date"
          aria-label="To"
          min={whole.first}
          max={whole.last}
          value={last}
          onChange={(e) => change(first, e.target.value)}
        />
      </span>
      {isDay(first) && isDay(last) && last >= "1000" && last < first && (
        <p role="alert">The first date is after the last one.</p>
      )}
    </>
  );
}
