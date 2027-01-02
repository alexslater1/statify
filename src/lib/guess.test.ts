import { describe, expect, it } from "vitest";
import { albumStreams, stream } from "../test/fixtures.ts";
import { buildHistory } from "./history.ts";
import type { StreamRecord } from "./spotify/files.ts";
import { findAlbumListens } from "./stats/albums.ts";

const TRACKS = [..."ABCDEFGHIJ"];
const artist = "The Test Pilots";
/** As account data has them, without the album or shuffle. */
const account = (streams: StreamRecord[]) =>
  streams.map(({ endTime, artistName, trackName, msPlayed }) => ({
    endTime,
    artistName,
    trackName,
    msPlayed,
  }));
const before = albumStreams("2025-01-01 10:00", TRACKS);
const later = (tracks: string[]) =>
  account(albumStreams("2025-06-01 10:00", tracks));

function guesses(...records: StreamRecord[][]) {
  const { streams, albums } = buildHistory(records.flat(), []);
  return streams
    .filter((s) => s.guessed)
    .map((s) => (s.album === null ? null : albums[s.album].title));
}
const listens = (...records: StreamRecord[][]) =>
  findAlbumListens(buildHistory(records.flat(), [])).map((l) => l.day);

describe("guessAlbums", () => {
  it("gives account data the album each song was played from before", () => {
    expect(guesses(before, later(["A", "New"]))).toEqual(["Night Shift", null]);
    expect(guesses(later(["A"]))).toEqual([null]);
  });

  it("leaves extended history as it is", () => {
    const shuffled = albumStreams("2025-03-01 10:00", TRACKS, {
      shuffle: true,
    });
    const { streams } = buildHistory([...before, ...shuffled], []);
    expect(streams.map((s) => s.shuffle)).toEqual([
      ...before.map(() => false),
      ...shuffled.map(() => true),
    ]);
    expect(streams.some((s) => s.guessed)).toBe(false);
  });

  it("picks the album the songs around it are on", () => {
    const hits = albumStreams("2025-02-01 10:00", ["X", "A", "Y", "Z"], {
      album: "Greatest Hits",
    });
    const often = ["03", "04", "05"].flatMap((month) =>
      albumStreams(`2025-${month}-01 10:00`, ["A"], { album: "Greatest Hits" }),
    );
    expect(guesses(before, hits, often, later(["A", "B", "C"]))[0]).toBe(
      "Night Shift",
    );
    // With nothing to go by, it's the one it's played from most
    expect(guesses(before, hits, often, later(["A"]))).toEqual([
      "Greatest Hits",
    ]);
  });

  it("counts an album played in order, but not on shuffle", () => {
    const june = ["2025-01-01", "2025-06-01"];
    expect(listens(before, later(TRACKS))).toEqual(june);
    // A skipped track is still in order
    expect(listens(before, later([..."ABCEFGHIJ"]))).toEqual(june);
    expect(listens(before, later([..."CAJEBHDGFI"]))).toEqual(["2025-01-01"]);
  });

  it("goes by sittings with more of the album for its order", () => {
    // Picked in another order more often than the album's been played
    const picked = ["02", "03", "04"].flatMap((month) => [
      ...albumStreams(`2025-${month}-01 10:00`, ["B", "A"]),
      ...albumStreams(`2025-${month}-05 10:00`, ["F", "E"]),
      ...albumStreams(`2025-${month}-09 10:00`, ["J", "I"]),
    ]);
    expect(listens(before, picked, later(TRACKS))).toEqual([
      "2025-01-01",
      "2025-06-01",
    ]);
  });

  it("doesn't match songs by other artists", () => {
    const other = [stream("2025-06-01 10:00", "A", "Jo Example")];
    expect(guesses(before, other)).toEqual([null]);
    expect(guesses(before, [stream("2025-06-01 10:00", "A", artist)])).toEqual([
      "Night Shift",
    ]);
  });
});
