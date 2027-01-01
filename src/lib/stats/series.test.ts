import { describe, expect, it } from "vitest";
import { albumStreams, stream } from "../../test/fixtures.ts";
import { buildHistory } from "../history.ts";
import { findAlbumListens } from "./albums.ts";
import {
  artistMonths,
  noData,
  series,
  topEach,
  weekdayHour,
} from "./series.ts";

const { streams } = buildHistory(
  [
    stream("2025-01-07 09:00", "Sundial", "Jo Example", 60_000),
    stream("2025-01-08 09:00", "Paper Lanterns", "The Test Pilots", 180_000),
    stream("2025-01-08 09:10", "Sundial", "Jo Example", 200_000),
    stream("2025-01-08 09:20", "Night Bus", "The Test Pilots", 10_000),
    stream("2025-01-20 09:00", "Paper Lanterns", "The Test Pilots", 180_000),
    stream("2025-02-03 09:00", "Paper Lanterns", "The Test Pilots", 180_000),
  ],
  [],
);

describe("series", () => {
  it("has every day, including empty ones", () => {
    const days = series(
      streams,
      { first: "2025-01-08", last: "2025-01-10" },
      "day",
      [],
    );
    expect(days).toEqual([
      {
        key: "2025-01-08",
        first: "2025-01-08",
        last: "2025-01-08",
        ms: 390_000,
        streams: 3,
        plays: 2,
        // Jo Example: one 200s stream to The Test Pilots' two for 190s
        topArtist: 0,
        partial: false,
      },
      {
        key: "2025-01-09",
        first: "2025-01-09",
        last: "2025-01-09",
        ms: 0,
        streams: 0,
        plays: 0,
        topArtist: null,
        partial: false,
      },
      {
        key: "2025-01-10",
        first: "2025-01-10",
        last: "2025-01-10",
        ms: 0,
        streams: 0,
        plays: 0,
        topArtist: null,
        partial: false,
      },
    ]);
  });

  it("runs weeks Monday to Sunday, marking weeks cut off by the period", () => {
    const weeks = series(
      streams,
      { first: "2025-01-08", last: "2025-01-21" },
      "week",
      [],
    );
    expect(
      weeks.map(({ key, first, last, ms, partial }) => ({
        key,
        first,
        last,
        ms,
        partial,
      })),
    ).toEqual([
      {
        key: "2025-W02",
        first: "2025-01-06",
        last: "2025-01-12",
        ms: 390_000,
        partial: true,
      },
      {
        key: "2025-W03",
        first: "2025-01-13",
        last: "2025-01-19",
        ms: 0,
        partial: false,
      },
      {
        key: "2025-W04",
        first: "2025-01-20",
        last: "2025-01-26",
        ms: 180_000,
        partial: true,
      },
    ]);
  });

  it("marks months cut off by the period or with days of no data", () => {
    const months = series(
      streams,
      { first: "2025-01-15", last: "2025-03-31" },
      "month",
      ["2025-02-10"],
    );
    expect(
      months.map(({ key, ms, partial }) => ({ key, ms, partial })),
    ).toEqual([
      { key: "2025-01", ms: 180_000, partial: true },
      { key: "2025-02", ms: 180_000, partial: true },
      { key: "2025-03", ms: 0, partial: false },
    ]);
  });

  it("ignores streams outside the period", () => {
    const [day] = series(
      streams,
      { first: "2025-01-07", last: "2025-01-07" },
      "day",
      [],
    );
    expect(day).toMatchObject({ ms: 60_000, streams: 1 });
  });

  it("picks the first artist to appear when two have the same time", () => {
    const { streams } = buildHistory(
      [
        stream("2025-01-01 09:00", "A", "Jo Example"),
        stream("2025-01-01 09:05", "B", "The Test Pilots"),
      ],
      [],
    );
    const [day] = series(
      streams,
      { first: "2025-01-01", last: "2025-01-01" },
      "day",
      [],
    );
    expect(day.topArtist).toBe(0);
  });
});

describe("topEach", () => {
  it("ranks each week's artists by time, with none in an empty week", () => {
    const period = { first: "2025-01-08", last: "2025-01-21" };
    const weeks = topEach(streams, [], period, "week", [], 5);
    expect(weeks.map(({ key, topArtists }) => [key, topArtists])).toEqual([
      [
        "2025-W02", // 7 January's stream is before the period
        [
          { artist: 0, ms: 200_000, plays: 1 },
          { artist: 1, ms: 190_000, plays: 1 },
        ],
      ],
      ["2025-W03", []],
      ["2025-W04", [{ artist: 1, ms: 180_000, plays: 1 }]],
    ]);
  });

  it("ranks songs by plays, leaving out ones only skipped", () => {
    const period = { first: "2025-01-01", last: "2025-01-31" };
    const [month] = topEach(streams, [], period, "month", [], 5);
    // Night Bus only got ten seconds
    expect(month.topSongs).toEqual([
      { song: 0, plays: 2, ms: 260_000 },
      { song: 1, plays: 2, ms: 360_000 },
    ]);
  });

  it("gives no more than asked for", () => {
    const period = { first: "2025-01-01", last: "2025-02-28" };
    const months = topEach(streams, [], period, "month", [], 1);
    expect(months.map((m) => m.topArtists.map((a) => a.artist))).toEqual([
      [1],
      [1],
    ]);
  });

  it("ranks albums by full listens, not time", () => {
    const tracks = ["A", "B", "C", "D", "E"];
    const sundials = { album: "Sundials" };
    const history = buildHistory(
      [
        // Longer in all, but only listened to in full once
        ...albumStreams("2025-01-06 10:00", tracks),
        ...albumStreams("2025-01-07 10:00", ["A", "B", "C"]),
        ...albumStreams("2025-01-08 10:00", ["A", "B", "C"]),
        ...albumStreams("2025-01-09 10:00", tracks, sundials),
        ...albumStreams("2025-01-10 10:00", tracks, sundials),
        // Another month, and outside the period
        ...albumStreams("2025-02-10 10:00", tracks),
        ...albumStreams("2025-03-10 10:00", tracks),
      ],
      [],
    );
    const months = topEach(
      history.streams,
      findAlbumListens(history),
      { first: "2025-01-01", last: "2025-02-28" },
      "month",
      [],
      5,
    );
    expect(
      months.map((m) => [
        m.albumListens,
        m.topAlbums.map((a) => [history.albums[a.album].title, a.listens]),
      ]),
    ).toEqual([
      [
        3,
        [
          ["Sundials", 2],
          ["Night Shift", 1],
        ],
      ],
      [1, [["Night Shift", 1]]],
    ]);
  });
});

describe("noData", () => {
  it("is when none of its days in the period are covered", () => {
    const period = { first: "2025-01-08", last: "2025-01-21" };
    const [week] = series(streams, period, "week", []);
    const days = ["2025-01-08", "2025-01-09", "2025-01-10", "2025-01-11"];
    expect(noData(week, period, new Set(days))).toBe(false);
    expect(noData(week, period, new Set([...days, "2025-01-12"]))).toBe(true);
  });
});

describe("weekdayHour", () => {
  it("adds up listening by local weekday, Monday first, and hour", () => {
    const { streams } = buildHistory(
      [
        stream("2025-01-06 09:15", "A", "B", 60_000), // Monday 09:15
        stream("2025-01-06 09:45", "A", "B", 60_000),
        // Sunday in UTC, but Monday 00:30 in UK summer time
        stream("2025-07-06 23:30", "A", "B", 60_000),
      ],
      [],
    );
    const grid = weekdayHour(streams);
    expect(grid).toHaveLength(7);
    expect(grid[0][9]).toBe(120_000);
    expect(grid[0][0]).toBe(60_000);
    expect(grid[6][23]).toBe(0);
  });
});

describe("artistMonths", () => {
  // Jo Example is artist 0 and The Test Pilots 1, in order of first play
  it("gives each artist's time per month, in the order asked", () => {
    expect(
      artistMonths(
        streams,
        { first: "2025-01-01", last: "2025-02-28" },
        [1, 0],
      ),
    ).toEqual([
      [180_000 + 10_000 + 180_000, 180_000],
      [60_000 + 200_000, 0],
    ]);
  });

  it("leaves out streams outside the period, even in its months", () => {
    expect(
      artistMonths(streams, { first: "2025-01-10", last: "2025-03-31" }, [1]),
    ).toEqual([[180_000, 180_000, 0]]);
  });

  it("gives zeros for an artist with no streams", () => {
    expect(
      artistMonths(streams, { first: "2025-01-01", last: "2025-01-31" }, [7]),
    ).toEqual([[0]]);
  });
});
