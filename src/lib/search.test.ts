import { describe, expect, it } from "vitest";
import { stream } from "../test/fixtures.ts";
import { buildHistory } from "./history.ts";
import { buildSearchIndex, search } from "./search.ts";

const times = (n: number, title: string, artist: string, ms?: number) =>
  Array.from({ length: n }, (_, i) =>
    stream(`2025-01-01 ${String(i).padStart(2, "0")}:00`, title, artist, ms),
  );
const index = buildSearchIndex(
  buildHistory(
    [
      ...times(1, "Sun", "Jo Example"),
      ...times(2, "Sundial", "Jo Example"),
      ...times(5, "Paper Sundial", "The Test Pilots"),
      ...times(4, "Unsung", "The Test Pilots"),
      ...times(3, "Don't Look Down", "Björk Placeholder"),
      ...times(1, "Sunk", "AC/Sample", 10_000), // never long enough to be a play
    ],
    [],
  ),
);
const find = (query: string, limit = 10) => {
  const found = search(index, query, { artists: limit, songs: limit });
  return {
    artists: found.artists.map((a) => a.artist.name),
    songs: found.songs.map((s) => s.song.title),
  };
};

describe("search", () => {
  it("puts exact names first, then starts of words, most played first", () => {
    expect(find("sun").songs).toEqual([
      "Sun",
      "Paper Sundial",
      "Sundial",
      "Sunk",
      "Unsung",
    ]);
  });

  it("finds artists, and songs by them", () => {
    expect(find("test pi")).toEqual({
      artists: ["The Test Pilots"],
      songs: ["Paper Sundial", "Unsung"],
    });
  });

  it("finds a song by its title and artist, in either order", () => {
    expect(find("sundial jo").songs).toEqual(["Sundial"]);
    expect(find("jo sundial").songs).toEqual(["Sundial"]);
  });

  it("ignores case, accents and punctuation", () => {
    expect(find("BJORK").artists).toEqual(["Björk Placeholder"]);
    expect(find("dont look").songs).toEqual(["Don't Look Down"]);
    expect(find("don’t").songs).toEqual(["Don't Look Down"]);
    expect(find("acsample").artists).toEqual(["AC/Sample"]);
    expect(find("ac/sa").artists).toEqual(["AC/Sample"]);
  });

  it("gives plays and time to show beside each", () => {
    const found = search(index, "sundial jo", { artists: 1, songs: 1 });
    expect(found.songs[0]).toMatchObject({
      plays: 2,
      artist: { name: "Jo Example" },
    });
    expect(search(index, "jo", { artists: 1, songs: 1 }).artists[0].ms).toBe(
      3 * 180_000,
    );
  });

  it("stops at the limit", () => {
    expect(find("sun", 2).songs).toEqual(["Sun", "Paper Sundial"]);
  });

  it("finds nothing for an empty or unknown search", () => {
    expect(find("  ")).toEqual({ artists: [], songs: [] });
    expect(find("zzz")).toEqual({ artists: [], songs: [] });
  });
});
