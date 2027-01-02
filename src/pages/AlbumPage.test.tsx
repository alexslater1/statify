import { describe, expect, it } from "vitest";
import { buildLibrary } from "../lib/library.ts";
import { loadExports } from "../lib/spotify/exports.ts";
import { calendarYear, periodIn } from "../lib/stats/dates.ts";
import type { Period } from "../lib/stats/period.ts";
import { extendedFile, extendedRow } from "../test/fixtures.ts";
import { html, text } from "../test/render.tsx";
import { AlbumPage } from "./AlbumPage.tsx";
import { SongPage } from "./SongPage.tsx";

/** Six-minute tracks, one after another. */
const play = (day: string, tracks: string) =>
  [...tracks].map((track, i) =>
    extendedRow(`${day}T10:${10 + i * 6}:00Z`, track, undefined, 360_000),
  );
const library = buildLibrary(
  loadExports([
    extendedFile("history", "Audio_2025", [
      ...play("2024-12-30", "ABCDE"),
      ...play("2025-01-01", "ABCD"),
      ...play("2025-01-02", "ABCE"),
      ...play("2025-01-03", "ABCE"),
      ...play("2025-02-01", "A"),
    ]),
  ]),
);
const view = (dates: Period | null) => ({
  library,
  dates,
  period: periodIn(library.period!, dates),
  dateFilter: "[dates]",
});
const page = (title: string, dates: Period | null = null) => (
  <AlbumPage
    {...view(dates)}
    album={library.history.albums.find((a) => a.title === title)}
  />
);

describe("AlbumPage", () => {
  it("sums up the album", () => {
    expect(text(page("Night Shift"))).toContain(
      "Night Shift by The Test Pilots [dates] Full listens 4 last on 3 Jan 2025 Rank #1 of your albums, by full listens Time listened 1.8 h Plays 18 of songs",
    );
  });

  it("ranks an EP among the EPs", () => {
    const rows = [..."ABCD"].map((track, i) =>
      extendedRow(`2025-03-01T10:${10 + i * 3}:00Z`, track),
    );
    const library = buildLibrary(
      loadExports([extendedFile("history", "Audio_2025", rows)]),
    );
    const ep = (
      <AlbumPage
        library={library}
        dates={null}
        period={library.period}
        dateFilter="[dates]"
        album={library.history.albums[0]}
      />
    );
    expect(text(ep)).toContain("Rank #1 of your EPs, by full listens");
    expect(text(ep)).toContain("At least 80% of the EP in one sitting");
  });

  it("ranks its tracks", () => {
    const words = text(page("Night Shift"));
    expect(words).toContain(
      "in full listens or not. 1 A 5 2 B 4 3 C 4 4 E 3 5 D 2",
    );
  });

  it("only counts the dates chosen, and keeps them in links", () => {
    const last = page("Night Shift", calendarYear("2024"));
    expect(text(last)).toContain("Full listens 1 last on 30 Dec 2024");
    expect(html(last)).toContain(
      'href="#/song/thetestpilots/a?from=2024-01-01&amp;to=2024-12-31"',
    );
  });

  it("has no listens or rank when it was only played in part", () => {
    const words = text(
      page("Night Shift", { first: "2025-02-01", last: "2025-02-01" }),
    );
    expect(words).toContain("Full listens 0 Rank – ");
    expect(words).not.toContain("Full listens per month");
  });

  it("says when it isn't in the exports", () => {
    expect(text(page("Nothing"))).toContain("Album not found");
  });

  it("is linked to from its songs", () => {
    const song = <SongPage {...view(null)} song={library.history.songs[0]} />;
    expect(text(song)).toContain("A by The Test Pilots , from Night Shift");
    expect(html(song)).toContain('href="#/album/thetestpilots/nightshift"');
  });
});
