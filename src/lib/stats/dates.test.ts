import { describe, expect, it } from "vitest";
import { calendarYear, isDay, periodIn, yearOf, yearsIn } from "./dates.ts";

const whole = { first: "2021-12-25", last: "2024-09-28" };

describe("periodIn", () => {
  it("is everything when no dates are chosen", () => {
    expect(periodIn(whole, null)).toEqual(whole);
  });

  it("stops where the history does", () => {
    expect(periodIn(whole, calendarYear("2022"))).toEqual(calendarYear("2022"));
    expect(periodIn(whole, calendarYear("2021"))).toEqual({
      first: "2021-12-25",
      last: "2021-12-31",
    });
    expect(periodIn(whole, calendarYear("2024"))).toEqual({
      first: "2024-01-01",
      last: "2024-09-28",
    });
  });

  it("is null when the dates are outside the history", () => {
    expect(periodIn(whole, calendarYear("2019"))).toBeNull();
    expect(periodIn(whole, calendarYear("2025"))).toBeNull();
  });
});

describe("yearOf", () => {
  it("only names whole years", () => {
    expect(yearOf(calendarYear("2023"))).toBe("2023");
    expect(yearOf({ first: "2023-01-01", last: "2023-12-30" })).toBeNull();
    expect(yearOf({ first: "2022-01-01", last: "2023-12-31" })).toBeNull();
  });
});

describe("yearsIn", () => {
  it("lists every year, newest first", () => {
    expect(yearsIn(whole)).toEqual(["2024", "2023", "2022", "2021"]);
  });
});

describe("isDay", () => {
  it("knows real days", () => {
    expect(isDay("2024-02-29")).toBe(true);
    for (const text of ["2025-02-29", "2025-13-01", "2025-1-1", "", "soon"]) {
      expect(isDay(text)).toBe(false);
    }
  });
});
