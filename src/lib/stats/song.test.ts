import { describe, expect, it } from "vitest";
import { stream } from "../../test/fixtures.ts";
import { buildHistory } from "../history.ts";
import { wholeHistory } from "./period.ts";
import { songStats } from "./song.ts";

const MINUTE = 60_000;
const history = buildHistory(
  [
    stream("2024-11-10 09:00", "A", "The Test Pilots", MINUTE),
    stream("2024-11-11 09:00", "A", "The Test Pilots", MINUTE),
    stream("2024-11-12 09:00", "B", "The Test Pilots", MINUTE),
    // Nothing in December
    stream("2025-01-05 09:00", "B", "The Test Pilots", MINUTE),
    stream("2025-01-06 09:00", "B", "The Test Pilots", MINUTE),
    stream("2025-01-07 09:00", "B", "The Test Pilots", MINUTE),
    // The same title, but another artist's song
    stream("2025-01-08 09:00", "A", "Jo Example", MINUTE),
    stream("2025-01-09 09:00", "A", "Jo Example", MINUTE),
    stream("2025-01-10 09:00", "A", "Jo Example", MINUTE),
    // Too short to count as a play
    stream("2025-01-11 09:00", "C", "The Test Pilots", 10_000),
  ],
  [],
);
const stats = (title: string, artist: string) =>
  songStats(
    history,
    wholeHistory(history),
    history.songs.find(
      (s) => s.title === title && history.artists[s.artist].name === artist,
    )!.id,
  );

describe("songStats", () => {
  it("ranks the song by plays among all songs", () => {
    expect(stats("B", "The Test Pilots")).toMatchObject({
      plays: 4,
      ms: 4 * MINUTE,
      rank: 1,
    });
    expect(stats("A", "Jo Example")).toMatchObject({ plays: 3, rank: 2 });
  });

  it("ranks it among its artist's songs, with its share of their plays", () => {
    const a = stats("A", "The Test Pilots");
    expect(a).toMatchObject({ rank: 3, artistRank: 2 });
    expect(a.artistShare).toBeCloseTo(2 / 6);
  });

  it("ranks it in each year, or not at all in years it wasn't played", () => {
    const years = stats("A", "The Test Pilots").years;
    expect(years.map((y) => [y.year, y.plays, y.rank])).toEqual([
      ["2024", 2, 1],
      ["2025", 0, null],
    ]);
  });

  it("covers every month of the period", () => {
    const { months } = stats("B", "The Test Pilots");
    expect(months.map((m) => [m.key, m.plays])).toEqual([
      ["2024-11", 1],
      ["2024-12", 0],
      ["2025-01", 3],
    ]);
  });

  it("has no rank for a song never played for 30 seconds", () => {
    expect(stats("C", "The Test Pilots")).toMatchObject({
      plays: 0,
      ms: 10_000,
      rank: null,
      artistRank: null,
      artistShare: 0,
    });
  });
});
