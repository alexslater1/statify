import { describe, expect, it } from "vitest";
import { buildLibrary } from "../lib/library.ts";
import { loadExports } from "../lib/spotify/exports.ts";
import { calendarYear, periodIn } from "../lib/stats/dates.ts";
import type { Period } from "../lib/stats/period.ts";
import {
  extendedFile,
  extendedRow,
  historyFile,
  stream,
} from "../test/fixtures.ts";
import { html, text } from "../test/render.tsx";
import { ArtistPage } from "./ArtistPage.tsx";

const library = buildLibrary(
  loadExports([
    historyFile("export", 0, [
      stream("2024-12-30 10:00", "Paper Lanterns"),
      stream("2024-12-30 11:00", "Paper Lanterns"),
      stream("2025-01-01 10:00", "Sundial", "Jo Example"),
      stream("2025-01-02 10:00", "Skipped", "Al Placeholder", 10_000),
    ]),
  ]),
);
const page = (name: string, dates: Period | null = null) =>
  text(
    <ArtistPage
      library={library}
      dates={dates}
      period={periodIn(library.period!, dates)}
      dateFilter="[dates]"
      artist={library.history.artists.find((a) => a.name === name)}
    />,
  );

describe("ArtistPage", () => {
  it("sums up the artist", () => {
    expect(page("The Test Pilots")).toContain(
      "The Test Pilots [dates] Time listened 0.1 h Plays 2 Rank #1 of your artists, by time Share 65.5% of your listening Months at #1 1 of 2",
    );
  });

  it("gives each year, saying how much of it the data covers", () => {
    const words = page("The Test Pilots");
    expect(words).toContain("2024 from 30 Dec #1 0.1 h 100%");
    expect(words).toContain("2025 to 2 Jan – 0 h 0%");
  });

  it("lists only their songs", () => {
    const words = page("The Test Pilots");
    expect(words).toContain(
      "Top songs By plays of 30 seconds or more. 1 Paper Lanterns 2",
    );
    expect(words).not.toContain("Sundial");
  });

  it("leaves out top songs when none were played for long enough", () => {
    expect(page("Al Placeholder")).not.toContain("Top songs");
  });

  describe("albums", () => {
    const play = (day: string, album: string, tracks: string, name: string) =>
      [...tracks].map((track, i) => ({
        ...extendedRow(`${day}T10:${10 + i * 3}:00Z`, track, name),
        master_metadata_album_album_name: album,
      }));
    const library = buildLibrary(
      loadExports([
        extendedFile("history", "Audio_2025", [
          ...play("2024-12-01", "Night Shift", "ABCDEFG", "Jo Example"),
          ...play("2025-01-01", "Night Shift", "ABCDEFG", "Jo Example"),
          ...play("2025-01-02", "Sundials", "HIJK", "Jo Example"),
          ...play("2025-01-03", "Lanterns", "ABCDEFG", "Al Placeholder"),
          ...play("2025-01-04", "Skipped", "A", "The Test Pilots"),
        ]),
      ]),
    );
    const page = (name: string, dates: Period | null = null) => (
      <ArtistPage
        library={library}
        dates={dates}
        period={periodIn(library.period!, dates)}
        dateFilter="[dates]"
        artist={library.history.artists.find((a) => a.name === name)}
      />
    );
    const sub =
      "By how many times you listened to all or most of them in one sitting.";

    it("ranks only theirs, with EPs apart", () => {
      const words = text(page("Jo Example"));
      expect(words).toContain(
        `Top albums ${sub} 1 Night Shift 2 Top EPs ${sub} 1 Sundials 1`,
      );
      expect(words).not.toContain("Lanterns");
    });

    it("only counts the dates chosen, and keeps them in links", () => {
      const in2025 = page("Jo Example", calendarYear("2025"));
      expect(text(in2025)).toContain(`Top albums ${sub} 1 Night Shift 1`);
      expect(html(in2025)).toContain(
        'href="#/album/joexample/nightshift?from=2025-01-01&amp;to=2025-12-31"',
      );
    });

    it("leaves them out when there are none", () => {
      expect(text(page("Al Placeholder"))).not.toContain("Top EPs");
      expect(text(page("The Test Pilots"))).not.toContain("Top albums");
    });
  });

  it("says when the artist isn't in the exports", () => {
    expect(page("Nobody")).toContain("Artist not found");
  });

  it("only counts the dates chosen", () => {
    const words = page("Jo Example", calendarYear("2025"));
    expect(words).toContain("Plays 1 Rank #1 of your artists");
    expect(words).toContain("Months at #1 1 of 1");
    expect(words).not.toContain("Year by year"); // there's only one
    for (const year of ["2025", "2019"]) {
      expect(page("The Test Pilots", calendarYear(year))).toContain(
        "[dates] You didn't play them in these dates.",
      );
    }
  });
});
