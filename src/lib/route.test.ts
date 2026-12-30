import { describe, expect, it } from "vitest";
import { artistHref, parseRoute, songHref } from "./route.ts";

describe("parseRoute", () => {
  it.each(["thetestpilots", "ザテスト", "!!!", "a/b", "100%"])(
    "gets back the artist %s from their link",
    (key) => {
      const href = artistHref({ id: 0, key, name: "" });
      expect(parseRoute(href)).toEqual({ page: "artist", artist: key });
    },
  );

  it("gets back a song and its artist from their link", () => {
    const artist = { id: 0, key: "a/b", name: "" };
    const href = songHref({ id: 0, key: "100%", title: "", artist: 0 }, artist);
    expect(parseRoute(href)).toEqual({
      page: "song",
      artist: "a/b",
      song: "100%",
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
  ])("shows the overview for %j", (hash) => {
    expect(parseRoute(hash)).toEqual({ page: "overview" });
  });
});
