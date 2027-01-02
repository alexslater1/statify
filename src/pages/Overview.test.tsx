import { describe, expect, it } from "vitest";
import { buildLibrary } from "../lib/library.ts";
import { loadExports } from "../lib/spotify/exports.ts";
import { calendarYear, periodIn } from "../lib/stats/dates.ts";
import type { Period } from "../lib/stats/period.ts";
import {
  daily,
  extendedFile,
  extendedRow,
  historyFile,
  stream,
} from "../test/fixtures.ts";
import { text } from "../test/render.tsx";
import { Overview } from "./Overview.tsx";

type Files = Parameters<typeof loadExports>[0];
const overview = (...files: Files) => overviewOf(null, files);

function overviewOf(dates: Period | null, files: Files) {
  const exports = loadExports(files);
  const library = buildLibrary(exports);
  return text(
    <Overview
      exports={exports}
      library={library}
      dates={dates}
      period={library.period && periodIn(library.period, dates)}
      dateFilter="[dates]"
      onAdd={() => {}}
      onRemove={() => {}}
      onRemoveFile={() => {}}
      reading={null}
      notice={null}
    />,
  );
}

describe("Overview", () => {
  const older = historyFile("2025-11", 0, daily("2024-11-06", "2025-11-07"));
  const newer = historyFile("2026-09", 0, daily("2025-09-18", "2026-09-18"));

  it("says what the listening covers", () => {
    expect(overview(newer, older)).toContain(
      "682 streams from 6 Nov 2024 – 18 Sep 2026, merged from 2 exports.",
    );
    expect(overview(older)).toContain(
      "367 streams from 6 Nov 2024 – 7 Nov 2025. Times",
    );
  });

  it("has the listening, then the exports oldest first", () => {
    // Named so that folder order would put the newer one first
    const words = overview(
      historyFile("a", 0, daily("2025-09-18", "2026-09-18")),
      historyFile("b", 0, daily("2024-11-06", "2025-11-07")),
    );
    const order = [
      "Over time",
      "When you listen",
      "Most played",
      "Your data",
      "6 Nov 2024 – 7 Nov 2025 367 streams · b",
      "18 Sep 2025 – 18 Sep 2026 366 streams · a",
    ].map((heading) => words.indexOf(heading));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("ranks artists and songs", () => {
    const words = overview(
      historyFile("export", 0, [
        stream("2025-01-01 10:00", "Sundial", "Jo Example"),
        stream("2025-01-01 11:00", "Paper Lanterns"),
        stream("2025-01-01 12:00", "Paper Lanterns"),
      ]),
    );
    expect(words).toContain(
      "Top artists By time listened. 1 The Test Pilots 0.1 h 2 Jo Example 0.1 h",
    );
    expect(words).toContain(
      "Top songs By plays of 30 seconds or more. 1 Paper Lanterns · The Test Pilots 2 2 Sundial · Jo Example 1",
    );
  });

  describe("albums", () => {
    // Six minutes each, so they're too long for an EP
    const rows = ["A", "B", "C", "D", "E"].map((track, i) =>
      extendedRow(`2025-01-01T10:${10 + i * 6}:00Z`, track, undefined, 360_000),
    );
    const ep = ["F", "G", "H", "I"].map((track, i) => ({
      ...extendedRow(`2025-01-02T10:${10 + i * 2}:00Z`, track, "Jo", 120_000),
      master_metadata_album_album_name: "Sundials",
    }));
    const extended = (rows: object[]) =>
      overview(extendedFile("history", "Audio_2025", rows));

    it("has the albums listened to in full", () => {
      const words = extended([
        ...rows,
        extendedRow("2025-02-01T10:00:00Z", "A", undefined, 1_800_000),
      ]);
      expect(words).toContain(
        "Album listens 1 at least 80% in one sitting Different albums 1 Share 50% of your listening",
      );
    });

    it("has how many albums, and listens to them, in the totals", () => {
      const again = rows.map((row) => ({
        ...row,
        ts: row.ts.replace("2025-01-01", "2025-01-03"),
      }));
      const words = extended([...rows, ...again, ...ep]);
      expect(words).toContain("Songs 9 Albums 1 2 listens in full Days");
      expect(extended(rows.slice(1))).toContain("Songs 4 Days listened");
    });

    it("ranks albums by times listened to in full", () => {
      const words = extended(rows);
      expect(words).toContain(
        "Top albums By how many times you listened to all or most of them in one sitting. 1 Night Shift · The Test Pilots 1",
      );
      expect(words).toContain("Top albums each month");
      expect(extended(rows.slice(1))).not.toContain("Top albums");
      // Account data doesn't name albums
      expect(overview(older)).not.toContain("Top albums");
    });

    it("ranks EPs on their own, and leaves them out of the albums", () => {
      const words = extended([...rows, ...ep]);
      const sub =
        "By how many times you listened to all or most of them in one sitting.";
      expect(words).toContain(
        `Top albums ${sub} 1 Night Shift · The Test Pilots 1 Top EPs ${sub} 1 Sundials · Jo 1`,
      );
      expect(words).toContain("1 album listen");
      expect(words).toContain("Album listens 1 ");
      expect(extended(rows)).not.toContain("Top EPs");
      const only = extended(ep);
      expect(only).toContain("Top EPs");
      expect(only).not.toContain("Top albums");
    });

    it("says when there aren't any", () => {
      expect(extended(rows.slice(1))).toContain(
        "You didn't listen to any albums in full in these dates.",
      );
    });

    it("says which dates' albums are worked out", () => {
      const account = historyFile("account", 0, [
        stream("2025-03-01 10:00", "A"),
      ]);
      const history = extendedFile("history", "Audio_2025", rows);
      expect(overview(history, account)).toContain("is from account data");
      expect(overview(history)).not.toContain("is from account data");
      expect(
        overviewOf({ first: "2025-03-01", last: "2025-03-01" }, [
          history,
          account,
        ]),
      ).toContain("albums in full in these dates. Your listening from");
    });

    it("asks for extended history, which names albums", () => {
      expect(overview(older)).toContain(
        "To see the albums you've listened to in full, add your Extended streaming history.",
      );
    });

    it("asks for history saved without shuffle again", () => {
      expect(
        extended(rows.map((row) => ({ ...row, shuffle: undefined }))),
      ).toContain(
        "Add history again to count the albums you've listened to in full.",
      );
    });
  });

  it("has the top artists and songs of every month, newest first", () => {
    const words = overview(
      historyFile("export", 0, [
        stream("2025-01-01 10:00", "Sundial", "Jo Example"),
        stream("2025-01-31 11:00"),
        stream("2025-01-31 12:00"),
        stream("2025-03-31 12:00", "Sundial", "Jo Example"),
      ]),
    );
    expect(words).toContain(
      "Top artists each month The 5 you listened to most, newest month first. Months Weeks " +
        "Mar 2025 3 min 1 Jo Example 3 min Feb 2025 No listening " +
        "Jan 2025 9 min 1 The Test Pilots 6 min 2 Jo Example 3 min",
    );
    expect(words).toContain(
      "Top songs each month The 5 you played most, newest month first. Months Weeks " +
        "Mar 2025 1 play 1 Sundial 1 play · Jo Example",
    );
  });

  it("gives each artist's total and busiest month", () => {
    const HOUR = 3_600_000;
    const words = overview(
      historyFile("export", 0, [
        stream("2025-01-01 10:00", undefined, undefined, HOUR),
        stream("2025-02-01 10:00", undefined, undefined, 2 * HOUR),
      ]),
    );
    expect(words).toContain("The Test Pilots 3 h · peak 2 h");
  });

  it("says when you listen most", () => {
    // Noon UTC is 13:00 in UK summer time; 12 July 2025 was a Saturday
    const words = overview(
      historyFile("export", 0, [
        ...daily("2025-07-01", "2025-07-31"),
        // July 2025 has five Tuesdays, so Saturday needs two more at 13:00
        stream("2025-07-12 12:30"),
        stream("2025-07-12 12:40"),
        stream("2025-07-13 20:00"),
        stream("2025-07-13 20:10"),
        stream("2025-07-13 20:20"),
      ]),
    );
    expect(words).toContain(
      "You listen most on Saturdays around 13:00, and most overall on Sundays.",
    );
  });

  it("only counts the dates chosen", () => {
    const files = [
      historyFile("export", 0, [
        stream("2024-12-31 10:00", "Night Shift", "Al Placeholder"),
        stream("2025-01-01 10:00", "Sundial", "Jo Example"),
        stream("2025-03-01 10:00", "Paper Lanterns"),
        stream("2026-01-01 10:00", "Night Shift", "Al Placeholder"),
      ]),
    ];
    const words = overviewOf(calendarYear("2025"), files);
    expect(words).toContain("2 streams from 1 Jan – 31 Dec 2025");
    expect(words).toContain("Plays 2 Artists 2 Songs 2 Days listened 2 of 365");
    expect(words).not.toContain("Al Placeholder");
    expect(overviewOf(null, files)).toContain("Al Placeholder");
  });

  it("says when nothing was played in the dates chosen", () => {
    const nothing = "You didn't listen to anything in these dates";
    const gap = [
      historyFile("export", 0, [
        stream("2024-01-01 10:00"),
        stream("2026-01-01 10:00"),
      ]),
    ];
    for (const year of ["2025", "2019"]) {
      const words = overviewOf(calendarYear(year), gap);
      expect(words).toContain(nothing);
      expect(words).toContain("[dates]"); // to choose others
      expect(words).not.toContain("Over time");
    }
  });

  it("starts with totals", () => {
    const words = overview(
      historyFile("export", 0, [
        stream("2025-01-01 10:00", "Sundial", "Jo Example"),
        stream("2025-01-01 11:00"),
        stream("2025-01-04 12:00"),
        // Too short to count as a play
        stream("2025-01-04 12:10", "Skipped", "Al Placeholder", 10_000),
      ]),
    );
    expect(words).toContain(
      "Time listened 0.2 h Plays 3 Artists 2 Songs 2 Days listened 2 of 4 Average day 5 min when you listened",
    );
  });

  it("leaves days with no data out of the days listened", () => {
    const words = overview(
      historyFile("export", 0, daily("2025-01-01", "2025-01-31")),
      historyFile("export", 2, daily("2025-03-01", "2025-03-31")),
    );
    expect(words).toContain("Days listened 62 of 62, plus 28 with no data");
  });

  it("flags gaps first, and anything else to check", () => {
    const gappy = overview(
      historyFile("export", 0, daily("2025-01-01", "2025-01-31")),
      historyFile("export", 2, daily("2025-03-01", "2025-03-31")),
    );
    expect(gappy).toContain("Gaps in your data No export covers 31 Jan 2025");
    // A missing file another export covers leaves no gap
    const covered = overview(
      historyFile("a", 0, daily("2025-01-01", "2025-01-31")),
      historyFile("a", 2, daily("2025-03-01", "2025-03-31")),
      historyFile("b", 0, daily("2025-01-01", "2025-03-31")),
    );
    expect(covered).toContain(
      "Check your data a is missing StreamingHistory_music_1.json.",
    );
    expect(overview(older)).not.toMatch(/Gaps in your data|Check your data/);
  });

  it("still shows the exports when there's no listening in them", () => {
    const words = overview(
      historyFile("export", 0, [
        stream("2025-01-01 10:00", "Paper Lanterns", "Unknown Artist"),
      ]),
    );
    expect(words).toContain("There's no listening in these exports.");
    expect(words).not.toContain("Over time");
    expect(words).toContain("1 stream · export");
  });
});
