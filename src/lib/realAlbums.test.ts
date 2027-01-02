import { describe, expect, it } from "vitest";
import { albumStreams } from "../test/fixtures.ts";
import { buildHistory } from "./history.ts";
import type { RealAlbum, RealAlbums } from "./realAlbums.ts";
import type { StreamRecord } from "./spotify/files.ts";
import { findAlbumListens } from "./stats/albums.ts";
import { findEps } from "./stats/eps.ts";

const TRACKS = [..."ABCDEFGHIJ"];
const at = "2025-01-01 10:00";
const later = "2025-06-01 10:00";

const real = (editions: string[][], more: Partial<RealAlbum> = {}) => ({
  id: "a",
  title: "Night Shift",
  types: ["Album"],
  released: "2020",
  editions: editions.map((tracks) => ({
    releases: 1,
    tracks: tracks.map((title) => ({ title, length: null })),
  })),
  ...more,
});
const known = (album: RealAlbum): RealAlbums => ({
  known: new Map([["thetestpilots/nightshift", album]]),
  added: [],
});
const added = (...albums: RealAlbum[]): RealAlbums => ({
  known: new Map(),
  added: albums.map((album) => ({ artist: "thetestpilots", album })),
});
/** As account data has them, without the album or shuffle. */
const account = (streams: StreamRecord[]) =>
  streams.map(({ endTime, artistName, trackName, msPlayed }) => ({
    endTime,
    artistName,
    trackName,
    msPlayed,
  }));

/** Each listen's album, how much of it was heard, and out of how many. */
function listens(albums: RealAlbums | undefined, ...records: StreamRecord[][]) {
  const history = buildHistory(records.flat(), [], albums);
  return findAlbumListens(history, findEps(history)).map(
    ({ album, heard, tracks }) => {
      const on = [...tracks].filter((song) => heard.has(song)).length;
      return `${history.albums[album].title} ${on}/${tracks.size}`;
    },
  );
}

describe("counting listens to real albums", () => {
  it("counts tracks that have never been played", () => {
    const half = albumStreams(at, TRACKS.slice(0, 5));
    expect(listens(undefined, half)).toEqual(["Night Shift 5/5"]);
    expect(listens(known(real([TRACKS])), half)).toEqual([]);
    expect(
      listens(known(real([TRACKS])), albumStreams(at, TRACKS.slice(0, 8))),
    ).toEqual(["Night Shift 8/10"]);
  });

  it("doesn't need songs that aren't really on it", () => {
    const extras = albumStreams(later, [..."KLMNOPQ"]);
    const whole = albumStreams(at, TRACKS);
    expect(listens(undefined, whole, extras)).toEqual([]);
    expect(listens(known(real([TRACKS])), whole, extras)).toEqual([
      "Night Shift 10/10",
    ]);
  });

  it("takes any edition, but not one that's under half the album", () => {
    const album = real([[...TRACKS, "K", "L", "M"], TRACKS, ["A", "B", "C"]]);
    expect(listens(known(album), albumStreams(at, TRACKS))).toEqual([
      "Night Shift 10/10",
    ]);
    expect(listens(known(album), albumStreams(at, ["A", "B", "C"]))).toEqual(
      [],
    );
  });

  it("counts a new mix or master as the track it's of", () => {
    for (const tag of ["2019 Mix", "2019 Digital Master"]) {
      const mix = albumStreams(
        at,
        TRACKS.map((t) => `${t} - ${tag}`),
      );
      expect(
        listens(known(real([TRACKS])), mix, albumStreams(later, TRACKS)),
      ).toEqual(["Night Shift 10/10", "Night Shift 10/10"]);
    }
  });

  it("doesn't count demos as the album", () => {
    const demos = albumStreams(
      at,
      TRACKS.map((t) => `${t} - Demo`),
    );
    expect(
      listens(known(real([TRACKS])), demos, albumStreams(later, TRACKS)),
    ).toEqual(["Night Shift 10/10"]);
  });

  it("matches a live album to live versions", () => {
    const live = albumStreams(
      at,
      TRACKS.map((t) => `${t} - Live at the Hall`),
    );
    const studio = albumStreams(later, TRACKS, { album: "Sundials" });
    const album = real([TRACKS], { types: ["Album", "Live"] });
    expect(listens(known(album), live, studio)).toEqual([
      "Night Shift 10/10",
      "Sundials 10/10",
    ]);
  });

  it("goes by its real type for EPs", () => {
    const eps = (types: string[]) => {
      const streams = albumStreams(at, TRACKS.slice(0, 5));
      const album = known(real([TRACKS.slice(0, 5)], { types }));
      return findEps(buildHistory(streams, [], album)).size;
    };
    expect(eps(["Album"])).toBe(0);
    expect(eps(["EP"])).toBe(1);
  });
});

describe("albums the exports don't name", () => {
  it("counts them in account data, unless they're on shuffle", () => {
    const albums = added(real([TRACKS]));
    const inOrder = account(albumStreams(at, TRACKS));
    const shuffled = account(albumStreams(later, [..."JCAIEGBHDF"]));
    expect(listens(undefined, inOrder)).toEqual([]);
    expect(listens(albums, inOrder, shuffled)).toEqual(["Night Shift 10/10"]);
  });

  it("includes songs that were singles first", () => {
    const single = albumStreams(at, ["A"], { album: "A" });
    const { streams, albums } = buildHistory(
      [...single, ...account(albumStreams(later, TRACKS))],
      [],
      added(real([TRACKS])),
    );
    expect(albums.map(({ title }) => title)).toEqual(["Night Shift"]);
    expect(streams.every(({ album }) => album === 0)).toBe(true);
  });

  it("leaves out other artists' songs and ones it doesn't have", () => {
    const { streams } = buildHistory(
      account([
        ...albumStreams(at, ["A"], { artist: "Jo Example" }),
        ...albumStreams(later, ["A", "Z"]),
      ]),
      [],
      added(real([TRACKS])),
    );
    expect(streams.map(({ album }) => album)).toEqual([null, 0, null]);
  });
});
