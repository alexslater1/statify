import { describe, expect, it } from "vitest";
import { buildLibrary } from "../lib/library.ts";
import { loadExports } from "../lib/spotify/exports.ts";
import { historyFile, stream } from "../test/fixtures.ts";
import { text } from "../test/render.tsx";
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
const page = (name: string) =>
  text(
    <ArtistPage
      library={library}
      artist={library.history.artists.find((a) => a.name === name)}
    />,
  );

describe("ArtistPage", () => {
  it("sums up the artist", () => {
    expect(page("The Test Pilots")).toContain(
      "The Test Pilots Time listened 0.1 h Plays 2 Rank #1 of your artists, by time Share 65.5% of your listening Months at #1 1 of 2",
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

  it("says when the artist isn't in the exports", () => {
    expect(page("Nobody")).toContain("Artist not found");
  });
});
