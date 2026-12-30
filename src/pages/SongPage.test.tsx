import { describe, expect, it } from "vitest";
import { buildLibrary } from "../lib/library.ts";
import { loadExports } from "../lib/spotify/exports.ts";
import { calendarYear, periodIn } from "../lib/stats/dates.ts";
import type { Period } from "../lib/stats/period.ts";
import { historyFile, stream } from "../test/fixtures.ts";
import { html, text } from "../test/render.tsx";
import { SongPage } from "./SongPage.tsx";

const library = buildLibrary(
  loadExports([
    historyFile("export", 0, [
      stream("2024-12-30 10:00", "Paper Lanterns"),
      stream("2024-12-30 11:00", "Paper Lanterns"),
      stream("2024-12-30 12:00", "Night Shift"),
      stream("2025-01-01 10:00", "Sundial", "Jo Example"),
    ]),
  ]),
);
const page = (title: string, dates: Period | null = null) => (
  <SongPage
    library={library}
    dates={dates}
    period={periodIn(library.period!, dates)}
    dateFilter="[dates]"
    song={library.history.songs.find((s) => s.title === title)}
  />
);

describe("SongPage", () => {
  it("sums up the song", () => {
    expect(text(page("Paper Lanterns"))).toContain(
      "Paper Lanterns by The Test Pilots [dates] Plays 2 Time listened 0.1 h Rank #1 of your songs, by plays Rank for the artist #1 of your songs by them Share of the artist 66.7% of your plays of them",
    );
  });

  it("links to the artist", () => {
    expect(html(page("Paper Lanterns"))).toContain(
      'href="#/artist/thetestpilots"',
    );
  });

  it("gives each year", () => {
    const words = text(page("Paper Lanterns"));
    expect(words).toContain("2024 from 30 Dec #1 2 0.1 h");
    expect(words).toContain("2025 to 1 Jan – 0 0 h");
  });

  it("says when the song isn't in the exports", () => {
    expect(text(page("Nothing"))).toContain("Song not found");
  });

  it("only counts the dates chosen, and keeps them in links", () => {
    const sundial = page("Sundial", calendarYear("2025"));
    expect(text(sundial)).toContain("Plays 1 ");
    expect(text(sundial)).toContain("Rank #1 of your songs");
    expect(html(sundial)).toContain(
      'href="#/artist/joexample?from=2025-01-01&amp;to=2025-12-31"',
    );
    expect(text(page("Paper Lanterns", calendarYear("2025")))).toContain(
      "[dates] You didn't play it in these dates.",
    );
  });
});
