import { describe, expect, it } from "vitest";
import {
  albumHref,
  artistHref,
  homeHref,
  pagePath,
  parseRoute,
  songHref,
} from "./route.ts";

describe("parseRoute", () => {
  it.each(["thetestpilots", "ザテスト", "!!!", "a/b", "100%"])(
    "gets back the artist %s from their link",
    (key) => {
      const href = artistHref({ id: 0, key, name: "" }, null);
      expect(parseRoute(href)).toEqual({
        page: "artist",
        artist: key,
        dates: null,
      });
    },
  );

  it("gets back a song and its artist from their link", () => {
    const artist = { id: 0, key: "a/b", name: "" };
    const href = songHref(
      { id: 0, key: "100%", title: "", artist: 0 },
      artist,
      null,
    );
    expect(parseRoute(href)).toEqual({
      page: "song",
      artist: "a/b",
      song: "100%",
      dates: null,
    });
  });

  it("gets back an album and its artist from their link", () => {
    const artist = { id: 0, key: "a/b", name: "" };
    const album = { id: 0, key: "100%", title: "", artist: 0 };
    expect(parseRoute(albumHref(album, artist, null))).toEqual({
      page: "album",
      artist: "a/b",
      album: "100%",
      dates: null,
    });
  });

  it.each([
    "",
    "#",
    "#/",
    "#/nonsense",
    "#/artist/",
    "#/artist/%E0%A4%A",
    "#/artist/a/b",
    "#/song/a",
    "#/song/a/",
    "#/album/a",
  ])("shows the overview for %j", (hash) => {
    expect(parseRoute(hash)).toEqual({ page: "overview", dates: null });
  });

  it("keeps the dates on every page", () => {
    const dates = { first: "2024-01-01", last: "2024-06-30" };
    const artist = { id: 0, key: "a", name: "" };
    const song = { id: 0, key: "b", title: "", artist: 0 };
    for (const href of [
      homeHref(dates),
      artistHref(artist, dates),
      songHref(song, artist, dates),
      albumHref(song, artist, dates),
    ]) {
      expect(parseRoute(href).dates).toEqual(dates);
    }
    expect(parseRoute(artistHref(artist, dates))).toMatchObject({
      page: "artist",
      artist: "a",
    });
  });

  it.each([
    "#/?from=2024-01-01",
    "#/?from=2024-02-30&to=2024-03-01",
    "#/?from=2024-06-01&to=2024-01-01",
    "#/?nonsense",
  ])("shows all time for %s", (hash) => {
    expect(parseRoute(hash)).toEqual({ page: "overview", dates: null });
  });
});

describe("pagePath", () => {
  it("is the same whatever the dates", () => {
    expect(pagePath("#/artist/a?from=2024-01-01&to=2024-12-31")).toBe(
      "#/artist/a",
    );
    expect(pagePath("")).toBe("#/");
  });
});
