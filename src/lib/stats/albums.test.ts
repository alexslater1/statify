import { describe, expect, it } from "vitest";
import { albumStreams, stream } from "../../test/fixtures.ts";
import { buildHistory } from "../history.ts";
import type { StreamRecord } from "../spotify/files.ts";
import { albumListening, findAlbumListens, topAlbums } from "./albums.ts";
import { wholeHistory } from "./period.ts";

const TRACKS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
const DELUXE = [...TRACKS, "K", "L", "M", "N", "O"];
const deluxe = { album: "Night Shift (Deluxe Edition)" };
/** Long before the rest, so every track on the album is known. */
const known = TRACKS.map((track, i) => ({
  ...albumStreams(`2024-01-${10 + i} 10:00`, [track])[0],
}));
const at = "2025-01-01 10:00";

function listens(...records: StreamRecord[][]) {
  const history = buildHistory(records.flat(), []);
  return findAlbumListens(history).map((l) => ({
    album: history.albums[l.album].title,
    day: l.day,
    heard: [...l.heard].map((song) => history.songs[song].title).join(""),
    of: l.tracks.size,
  }));
}

describe("findAlbumListens", () => {
  it("counts an album played from start to finish", () => {
    expect(listens(known, albumStreams(at, TRACKS))).toEqual([
      { album: "Night Shift", day: "2025-01-01", heard: "ABCDEFGHIJ", of: 10 },
    ]);
  });

  it("counts it with a fifth of it missed, but no more", () => {
    const missed = (n: number) =>
      listens(known, albumStreams(at, TRACKS.slice(n)));
    expect(missed(2)).toMatchObject([{ heard: "CDEFGHIJ", of: 10 }]);
    expect(missed(3)).toEqual([]);
  });

  it("doesn't count tracks skipped before 30 seconds", () => {
    const plays = albumStreams(at, TRACKS);
    const skipping = (n: number) =>
      plays.map((s, i) => (i < n ? { ...s, msPlayed: 20_000 } : s));
    expect(listens(known, skipping(2))).toHaveLength(1);
    expect(listens(known, skipping(3))).toEqual([]);
  });

  it("allows two other songs in the middle, but not three", () => {
    const interrupted = (n: number) => [
      ...albumStreams(at, TRACKS.slice(0, 5)),
      ...["X", "Y", "Z"]
        .slice(0, n)
        .map((track, i) => stream(`2025-01-01 10:${15 + i * 3}`, track, "Jo")),
      ...albumStreams(`2025-01-01 10:${15 + n * 3}`, TRACKS.slice(5)),
    ];
    expect(listens(known, interrupted(2))).toMatchObject([
      { heard: "ABCDEFGHIJ" },
    ]);
    expect(listens(known, interrupted(3))).toEqual([]);
  });

  it("allows a pause of half an hour, but no longer", () => {
    // The first half ends at 10:12, and each track is three minutes
    const paused = (secondHalf: string) => [
      ...albumStreams(at, TRACKS.slice(0, 5)),
      ...albumStreams(secondHalf, TRACKS.slice(5)),
    ];
    expect(listens(known, paused("2025-01-01 10:45"))).toHaveLength(1);
    expect(listens(known, paused("2025-01-01 10:46"))).toEqual([]);
  });

  it("doesn't count shuffle, unless it was only on at the start", () => {
    const shuffled = (n: number) => [
      ...albumStreams(at, TRACKS.slice(0, n), { shuffle: true }),
      ...albumStreams(
        `2025-01-01 10:${String(n * 3).padStart(2, "0")}`,
        TRACKS.slice(n),
      ),
    ];
    expect(listens(known, shuffled(10))).toEqual([]);
    expect(listens(known, shuffled(3))).toEqual([]);
    expect(listens(known, shuffled(2))).toHaveLength(1);
  });

  it("doesn't count streams that don't say if shuffle was on, or the album", () => {
    const plays = albumStreams(at, TRACKS);
    expect(
      listens(
        known,
        plays.map((s) => ({ ...s, shuffle: null })),
      ),
    ).toEqual([]);
    expect(
      listens(
        known,
        plays.map((s) => ({ ...s, album: undefined })),
      ),
    ).toEqual([]);
  });

  it("counts an album twice when it's played twice in a row", () => {
    expect(
      listens(known, albumStreams(at, [...TRACKS, ...TRACKS])),
    ).toMatchObject([{ heard: "ABCDEFGHIJ" }, { heard: "ABCDEFGHIJ" }]);
  });

  it("counts it once when only a song or two is repeated", () => {
    // Early on, and once most of the album has been heard
    for (const tracks of ["AABCDEFGHIJ", "ABCDEFGHHIJ", "ABCDEFGHIJAB"]) {
      expect(listens(known, albumStreams(at, [...tracks]))).toMatchObject([
        { heard: "ABCDEFGHIJ" },
      ]);
    }
  });

  it("doesn't count singles and short EPs", () => {
    expect(listens(albumStreams(at, ["A", "B", "C", "D"]))).toEqual([]);
    expect(listens(albumStreams(at, ["A", "B", "C", "D", "E"]))).toHaveLength(
      1,
    );
  });

  it("counts the main part of a deluxe edition", () => {
    const bonus = albumStreams("2024-06-01 10:00", DELUXE, deluxe);
    const main = albumStreams("2025-06-01 10:00", TRACKS, deluxe);
    // Nothing says where the main part ends
    expect(listens(bonus, main)).toMatchObject([{ of: 15 }]);
    // The standard edition does
    expect(listens(bonus, main, albumStreams(at, TRACKS))).toMatchObject([
      { album: "Night Shift", of: 15 },
      { album: "Night Shift", of: 10 },
      { album: "Night Shift", day: "2025-06-01", of: 10 },
    ]);
  });

  it("doesn't take a few songs from the standard edition as all of it", () => {
    const bonus = albumStreams("2024-06-01 10:00", DELUXE, deluxe);
    const some = TRACKS.slice(0, 8);
    const half = albumStreams(at, some, deluxe);
    // Played now and then, never through
    expect(listens(bonus, half, known.slice(0, 8))).toHaveLength(1);
    // Played through, but too little of the album to be an edition of it
    expect(
      listens(
        bonus,
        albumStreams(at, TRACKS.slice(0, 5), deluxe),
        albumStreams("2025-02-01 10:00", TRACKS.slice(0, 5)),
      ),
    ).toHaveLength(1);
  });
});

describe("albumListening", () => {
  const other = { album: "Sundials", artist: "Jo Example" };
  const history = buildHistory(
    [
      ...albumStreams("2025-01-01 10:00", TRACKS),
      ...albumStreams("2025-01-02 10:00", TRACKS, other),
      ...albumStreams("2025-01-03 10:00", TRACKS, other),
      // Half of this is after midnight
      ...albumStreams("2025-01-31 23:48", TRACKS),
      ...albumStreams("2025-02-10 10:00", TRACKS, { shuffle: true }),
    ],
    [],
  );
  const all = findAlbumListens(history);

  it("ranks albums by listens, and gives their share of listening", () => {
    const { listens, share } = albumListening(
      all,
      history,
      wholeHistory(history),
    );
    expect(listens).toHaveLength(4);
    const top = topAlbums(listens);
    expect(top.map((a) => [history.albums[a.album].title, a.listens])).toEqual([
      ["Night Shift", 2],
      ["Sundials", 2],
    ]);
    expect(top[0].ms).toBe(20 * 180_000);
    expect(share).toBeCloseTo(4 / 5);
  });

  it("counts a listen in the period it started in", () => {
    const february = albumListening(all, history, {
      first: "2025-02-01",
      last: "2025-02-28",
    });
    expect(february.listens).toEqual([]);
    // Six of its tracks still ended in February
    expect(february.share).toBeCloseTo(6 / 16);
  });

  it("is nothing when there's no listening", () => {
    const none = { first: "2026-01-01", last: "2026-01-31" };
    expect(albumListening(all, history, none)).toEqual({
      listens: [],
      share: 0,
    });
  });
});
