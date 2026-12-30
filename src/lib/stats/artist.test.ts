import { describe, expect, it } from "vitest";
import { stream } from "../../test/fixtures.ts";
import { buildHistory } from "../history.ts";
import { artistStats } from "./artist.ts";
import { wholeHistory } from "./period.ts";

const MINUTE = 60_000;
const history = buildHistory(
  [
    stream("2024-11-10 09:00", "A", "The Test Pilots", 3 * MINUTE),
    stream("2024-11-11 09:00", "B", "Jo Example", MINUTE),
    // Nobody in December
    stream("2025-01-05 09:00", "C", "Jo Example", 6 * MINUTE),
    stream("2025-01-06 09:00", "A", "The Test Pilots", MINUTE),
    stream("2025-01-07 09:00", "D", "The Test Pilots", MINUTE),
    stream("2025-01-08 09:00", "D", "The Test Pilots", MINUTE),
    // Too short to count as a play
    stream("2025-01-09 09:00", "E", "Al Placeholder", 10_000),
    stream("2026-02-01 09:00", "C", "Jo Example", MINUTE),
  ],
  [],
);
const stats = (name: string, limit?: number) =>
  artistStats(
    history,
    wholeHistory(history),
    history.artists.find((a) => a.name === name)!.id,
    limit,
  );

describe("artistStats", () => {
  it("ranks the artist by listening time, with their share", () => {
    const pilots = stats("The Test Pilots");
    expect(pilots).toMatchObject({ ms: 6 * MINUTE, plays: 4, rank: 2 });
    expect(pilots.share).toBeCloseTo((6 * MINUTE) / (14 * MINUTE + 10_000));
    expect(stats("Jo Example").rank).toBe(1);
    expect(stats("Al Placeholder")).toMatchObject({ plays: 0, rank: 3 });
  });

  it("ranks them in each year, or not at all in years they weren't played", () => {
    const years = (name: string) =>
      stats(name).years.map((y) => [y.year, y.rank]);
    expect(years("The Test Pilots")).toEqual([
      ["2024", 1],
      ["2025", 2],
      ["2026", null],
    ]);
    expect(stats("Jo Example").years[2].share).toBe(1);
  });

  it("counts the months they came first, out of those with listening", () => {
    expect(stats("The Test Pilots")).toMatchObject({
      monthsAtTop: 1,
      monthsListened: 3,
    });
    expect(stats("Jo Example").monthsAtTop).toBe(2);
  });

  it("covers every month of the period, with their share of each", () => {
    const { months } = stats("The Test Pilots");
    expect(months).toHaveLength(16);
    expect(months.slice(0, 3).map((m) => [m.key, m.plays])).toEqual([
      ["2024-11", 1],
      ["2024-12", 0],
      ["2025-01", 3],
    ]);
    expect(months[0].share).toBe(0.75);
    expect(months[1].share).toBe(0);
  });

  it("gives each month's top songs", () => {
    const { months } = stats("The Test Pilots");
    expect(
      months
        .slice(0, 3)
        .map((m) =>
          m.topSongs.map((s) => [history.songs[s.song].title, s.plays]),
        ),
    ).toEqual([
      [["A", 1]],
      [],
      [
        ["D", 2],
        ["A", 1],
      ],
    ]);
  });

  it("lists only their songs, by plays", () => {
    const titles = (limit?: number) =>
      stats("The Test Pilots", limit).topSongs.map((s) => [
        history.songs[s.song].title,
        s.plays,
      ]);
    expect(titles()).toEqual([
      ["A", 2],
      ["D", 2],
    ]);
    expect(titles(1)).toEqual([["A", 2]]);
  });
});
