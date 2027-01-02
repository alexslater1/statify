import { describe, expect, it } from "vitest";
import type { RealAlbum } from "./catalogue.ts";
import { checkAlbum } from "./check.ts";

const MINUTE = 60_000;
const TITLES = ["Ash", "Birch", "Cedar", "Dogwood", "Elm"];

const real = (tracks: [string, number | null][]): RealAlbum => ({
  id: "a",
  title: "Lanterns",
  types: ["Album"],
  released: "2020",
  editions: [
    {
      releases: 1,
      tracks: tracks.map(([title, length]) => ({ title, length })),
    },
  ],
});
const lanterns = real(TITLES.map((title, i) => [title, (i + 2) * MINUTE]));
const played = (change: (length: number, i: number) => number | null) =>
  TITLES.map((title, i) => ({ title, length: change((i + 2) * MINUTE, i) }));

describe("checkAlbum", () => {
  it("trusts an album with the same songs and lengths", () => {
    expect(
      checkAlbum(
        played((ms) => ms + 900),
        lanterns,
      ),
    ).toEqual({
      on: 5,
      songs: 5,
      same: 5,
      lengths: 5,
      ok: true,
    });
  });

  it("doesn't trust the same songs with other lengths, as if live", () => {
    const check = checkAlbum(
      played((ms) => ms + 40_000),
      lanterns,
    );
    expect(check).toMatchObject({ on: 5, same: 0, ok: false });
  });

  it("allows a few other lengths", () => {
    const check = checkAlbum(
      played((ms, i) => (i < 2 ? ms + 40_000 : ms)),
      lanterns,
    );
    expect(check).toMatchObject({ same: 3, lengths: 5, ok: true });
  });

  it("doesn't trust one that's missing over a fifth of the songs", () => {
    const check = checkAlbum(
      [
        ...played((ms) => ms),
        { title: "Fir", length: null },
        { title: "Gorse", length: null },
      ],
      lanterns,
    );
    expect(check).toMatchObject({ on: 5, songs: 7, ok: false });
  });

  it("goes by the songs alone when no lengths are known", () => {
    expect(
      checkAlbum(
        played(() => null),
        lanterns,
      ).ok,
    ).toBe(true);
    const unknown = real(TITLES.map((title) => [title, null]));
    expect(
      checkAlbum(
        played((ms) => ms),
        unknown,
      ).ok,
    ).toBe(true);
  });

  it("matches however a part is written, but not another part", () => {
    const album = real([
      ["Ash (Part 1)", MINUTE],
      ["Ash (Part 2)", 2 * MINUTE],
    ]);
    for (const title of ["Ash, Pt. 2", "Ash - Part 2", "Ash Part 2"]) {
      expect(checkAlbum([{ title, length: 2 * MINUTE }], album).ok).toBe(true);
      expect(checkAlbum([{ title, length: MINUTE }], album).ok).toBe(false);
    }
  });
});
