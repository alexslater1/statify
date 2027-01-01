import { describe, expect, it } from "vitest";
import { albumStreams } from "../test/fixtures.ts";
import { buildHistory } from "./history.ts";
import { albumOf } from "./stats/album.ts";

/** What's played from each release, in order: [release, tracks]. */
type Played = [album: string, tracks: string[], artist?: string];

const historyOf = (...played: Played[]) =>
  buildHistory(
    played.flatMap(([album, tracks, artist], i) =>
      albumStreams(`2025-01-01 ${10 + i}:00`, tracks, { album, artist }),
    ),
    [],
  );

/** The album each stream counts towards. */
function albumsOf(...played: Played[]) {
  const { streams, albums } = historyOf(...played);
  return streams.map((s) => (s.album === null ? null : albums[s.album].title));
}

describe("foldSingles", () => {
  const album: Played = ["Night Shift", ["Sundial", "Night Bus", "Lanterns"]];

  it("doesn't count a single as an album", () => {
    const { streams, albums } = historyOf(["Sundial", ["Sundial"]]);
    expect(albums).toEqual([]);
    expect(streams).toMatchObject([{ album: null, edition: null }]);
  });

  it("counts a single towards the album it's on", () => {
    const history = historyOf(
      ["Sundial", ["Sundial", "Sundial", "Sundial"]],
      album,
    );
    expect(history.albums).toEqual([
      { id: 0, key: "nightshift", title: "Night Shift", artist: 0 },
    ]);
    expect(history.streams.map((s) => s.album)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(new Set(history.streams.map((s) => s.edition)).size).toBe(1);
    // Even though it's played from the single more
    expect(albumOf(history, 0)).toBe(0);
  });

  it("knows a single by its title, whatever its tags", () => {
    for (const title of [
      "Sundial (feat. Jo Example)",
      "Sundial - Radio Edit",
      "SUNDIAL (Live)",
    ]) {
      expect(albumsOf([title, ["Sundial"]], album)[0]).toBe("Night Shift");
    }
  });

  it("counts a single with other versions of the song as a single", () => {
    const single: Played = ["Sundial", ["Sundial", "Sundial - Example Remix"]];
    expect(albumsOf(single)).toEqual([null, null]);
    // The album only has one of them
    expect(albumsOf(single, album).slice(0, 2)).toEqual(["Night Shift", null]);
  });

  it("counts a single with other songs when its title song is on an album", () => {
    expect(
      albumsOf(
        ["Sundial", ["Sundial", "Lanterns", "B-side"]],
        ["Night Shift", [...album[1], "Ferry"]],
      ).slice(0, 3),
    ).toEqual(["Night Shift", "Night Shift", null]);
  });

  it("doesn't take one single as the album of another", () => {
    // Each single before an album often has the ones before it too
    const played = albumsOf(
      ["Sundial", ["Sundial"]],
      ["Night Bus", ["Night Bus", "Sundial"]],
      ["Night Shift", ["Sundial", "Night Bus", "Lanterns"]],
    );
    expect(new Set(played)).toEqual(new Set(["Night Shift"]));
  });

  it("keeps EPs and albums named after a song", () => {
    const ep: Played = ["Sundial", ["Sundial", "Night Bus"]];
    expect(albumsOf(ep)).toEqual(["Sundial", "Sundial"]);
    // It's long enough not to be a single, even with the song on a bigger one
    const four = ["Sundial", "Night Bus", "Lanterns", "Ferry"];
    expect(
      albumsOf(["Sundial", four], ["Best Of", [...four, "Harbour"]])[0],
    ).toBe("Sundial");
  });

  it("keeps an album with one song played, if its title shows it's one", () => {
    expect(albumsOf(["Night Shift", ["Sundial"]])).toEqual(["Night Shift"]);
    expect(albumsOf(["Sundial - EP", ["Sundial"]])).toEqual(["Sundial - EP"]);
    expect(albumsOf(["Sundial (Deluxe Edition)", ["Sundial"]])).toEqual([
      "Sundial",
    ]);
  });

  it("picks the album a song is played from most", () => {
    expect(
      albumsOf(
        ["Sundial", ["Sundial"]],
        ["Best Of", ["Sundial"]],
        ["Night Shift", ["Sundial", "Sundial"]],
      )[0],
    ).toBe("Night Shift");
  });

  it("doesn't count a single towards another artist's album", () => {
    expect(
      albumsOf(["Sundial", ["Sundial"], "Jo Example"], album)[0],
    ).toBeNull();
  });
});
