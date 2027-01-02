import { describe, expect, it } from "vitest";
import type { Edition } from "./catalogue.ts";
import { toRealAlbum } from "./tracklists.ts";

const MINUTE = 60_000;
const TITLES = [..."ABCDEFGHIJ"];

const edition = (
  titles: string[],
  releases = 1,
  length: number | null = MINUTE,
): Edition => ({
  releases,
  tracks: titles.map((title) => ({ title, length })),
});
const tracklists = (...editions: Edition[]) =>
  toRealAlbum({
    id: "a",
    title: "Lanterns",
    types: ["Album"],
    released: "2020",
    editions,
  }).tracklists.map((titles) => titles.join(""));

describe("toRealAlbum", () => {
  it("keeps the editions with the whole album", () => {
    expect(
      tracklists(
        edition([...TITLES, "K", "L", "M"]),
        edition(TITLES),
        edition(["A", "B", "C"]),
      ),
    ).toEqual(["ABCDEFGHIJKLM", "ABCDEFGHIJ"]);
  });

  it("leaves out a rare edition that's missing a lot of the album", () => {
    expect(
      tracklists(
        edition(TITLES, 28),
        edition(TITLES.slice(0, 6), 1),
        edition(TITLES.slice(0, 9), 1),
        edition([...TITLES, "K"], 1),
      ),
    ).toEqual(["ABCDEFGHIJ", "ABCDEFGHI", "ABCDEFGHIJK"]);
  });

  it("leaves out tracks that are too short to count as played", () => {
    const some = edition(TITLES);
    some.tracks[3].length = 12_000;
    const unknown = edition([...TITLES, "K"], 1, null);
    expect(tracklists(some, unknown)).toEqual(["ABCEFGHIJ", "ABCEFGHIJK"]);
  });
});
