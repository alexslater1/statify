import { describe, expect, it } from "vitest";
import { albumStreams } from "../../test/fixtures.ts";
import { buildHistory } from "../history.ts";
import type { StreamRecord } from "../spotify/files.ts";
import { findAlbumListens } from "./albums.ts";
import { findEps } from "./eps.ts";

const at = "2025-01-01 10:00";
const tracks = (n: number) => [..."ABCDEFGHIJ"].slice(0, n);
const lasting = (minutes: number, streams: StreamRecord[]) =>
  streams.map((s) => ({ ...s, msPlayed: minutes * 60_000 }));

function eps(...records: StreamRecord[][]) {
  const history = buildHistory(records.flat(), []);
  return [...findEps(history)].map((id) => history.albums[id].title);
}

describe("findEps", () => {
  it("is 4 to 6 tracks", () => {
    for (const [n, found] of [
      [3, []],
      [4, ["Night Shift"]],
      [6, ["Night Shift"]],
      [7, []],
    ] as const) {
      expect(eps(albumStreams(at, tracks(n)))).toEqual(found);
    }
  });

  it("is under 30 minutes, so an album of a few long tracks isn't one", () => {
    expect(eps(lasting(5.9, albumStreams(at, tracks(5))))).toHaveLength(1);
    expect(eps(lasting(6, albumStreams(at, tracks(5))))).toEqual([]);
  });

  it("goes by how long tracks usually play for, not skips or repeats", () => {
    const long = (day: string, minutes: number) =>
      lasting(minutes, albumStreams(`${day} 10:00`, tracks(5)));
    expect(
      eps(long("2025-01-01", 7), long("2025-01-02", 7), long("2025-01-03", 1)),
    ).toEqual([]);
    expect(
      eps(long("2025-01-01", 3), long("2025-01-02", 3), long("2025-01-03", 9)),
    ).toHaveLength(1);
  });

  it("is anything called an EP", () => {
    const album = "Night Shift - EP";
    expect(eps(albumStreams(at, tracks(8), { album }))).toEqual([album]);
  });
});

describe("findAlbumListens", () => {
  it("counts four tracks if they're an EP", () => {
    const history = buildHistory(albumStreams(at, tracks(4)), []);
    expect(findAlbumListens(history)).toEqual([]);
    expect(findAlbumListens(history, findEps(history))).toHaveLength(1);
  });
});
