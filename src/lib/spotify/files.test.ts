import { describe, expect, it } from "vitest";
import {
  extendedRow,
  extendedStream,
  podcastRow,
  stream,
} from "../../test/fixtures.ts";
import {
  compactHistoryFile,
  compareHistoryFiles,
  historyFile,
  historyFileName,
  parseHistoryFile,
  splitPath,
} from "./files.ts";

describe("splitPath", () => {
  it("splits off the folder", () => {
    expect(splitPath("exports/2026-09/StreamingHistory_music_0.json")).toEqual({
      folder: "exports/2026-09",
      fileName: "StreamingHistory_music_0.json",
    });
  });

  it("gives an empty folder for a bare file name", () => {
    expect(splitPath("StreamingHistory_music_0.json")).toEqual({
      folder: "",
      fileName: "StreamingHistory_music_0.json",
    });
  });
});

describe("historyFile", () => {
  it("reads N from StreamingHistory_music_N.json", () => {
    expect(historyFile("StreamingHistory_music_0.json")).toEqual({
      extended: false,
      series: "StreamingHistory_music",
      number: 0,
      timeline: true,
    });
    expect(historyFile("StreamingHistory_music_12.json")?.number).toBe(12);
  });

  it("reads the year and number of extended history files", () => {
    expect(historyFile("Streaming_History_Audio_2023.json")).toEqual({
      extended: true,
      series: "Streaming_History_Audio_2023",
      number: 0,
      timeline: true,
    });
    expect(historyFile("Streaming_History_Audio_2023_2.json")).toMatchObject({
      series: "Streaming_History_Audio_2023",
      number: 2,
    });
    expect(historyFile("Streaming_History_Audio_2014-2016_1.json")).toEqual({
      extended: true,
      series: "Streaming_History_Audio_2014-2016",
      number: 1,
      timeline: true,
    });
  });

  it("keeps video history off the timeline", () => {
    expect(historyFile("Streaming_History_Video_2023_1.json")).toEqual({
      extended: true,
      series: "Streaming_History_Video_2023",
      number: 1,
      timeline: false,
    });
  });

  it.each([
    "StreamingHistory_music_3 (1).json",
    "StreamingHistory_music_.json",
    "StreamingHistory_music_0.json.bak",
    "streaminghistory_music_0.json",
    "StreamingHistory_podcast_0.json",
    "Streaming_History_Audio_2023 (1).json",
    "Streaming_History_Audio.json",
    "Streaming_History_Audio_23.json",
    "streaming_history_audio_2023.json",
    "ReadMeFirst_ExtendedStreamingHistory.pdf",
    "Payments.json",
  ])("ignores %s", (name) => {
    expect(historyFile(name)).toBeNull();
  });
});

describe("historyFileName", () => {
  it.each([
    "StreamingHistory_music_0.json",
    "StreamingHistory_music_7.json",
    "Streaming_History_Audio_2023.json",
    "Streaming_History_Audio_2023_1.json",
    "Streaming_History_Video_2014-2016_3.json",
  ])("names %s", (name) => {
    const file = historyFile(name)!;
    expect(historyFileName(file, file.number)).toBe(name);
  });
});

describe("compareHistoryFiles", () => {
  it("puts the timeline in order, then video history", () => {
    const names = [
      "Streaming_History_Video_2023.json",
      "Streaming_History_Audio_2024.json",
      "Streaming_History_Audio_2023_10.json",
      "Streaming_History_Audio_2023_2.json",
      "Streaming_History_Audio_2023.json",
      "Streaming_History_Video_2022.json",
    ];
    expect(
      names.sort((a, b) =>
        compareHistoryFiles(historyFile(a)!, historyFile(b)!),
      ),
    ).toEqual([
      "Streaming_History_Audio_2023.json",
      "Streaming_History_Audio_2023_2.json",
      "Streaming_History_Audio_2023_10.json",
      "Streaming_History_Audio_2024.json",
      "Streaming_History_Video_2022.json",
      "Streaming_History_Video_2023.json",
    ]);
  });
});

describe("parseHistoryFile", () => {
  it("reads each stream's four fields and drops anything else", () => {
    const text = JSON.stringify([
      { ...stream("2025-03-01 09:15"), extra: true },
    ]);
    expect(parseHistoryFile("a.json", text)).toEqual([
      stream("2025-03-01 09:15"),
    ]);
  });

  it("reads an empty file as no streams", () => {
    expect(parseHistoryFile("a.json", "[]")).toEqual([]);
  });

  it("rejects invalid JSON", () => {
    expect(() => parseHistoryFile("a.json", "[{")).toThrow(
      "a.json isn't valid JSON",
    );
  });

  it.each([
    ["an object", { endTime: "2025-03-01 09:15" }],
    [
      "a missing field",
      [{ endTime: "2025-03-01 09:15", artistName: "A", trackName: "B" }],
    ],
    ["msPlayed as text", [{ ...stream("2025-03-01 09:15"), msPlayed: "1000" }]],
    ["another date format", [stream("2025-03-01T09:15:00Z")]],
  ])("rejects %s", (_, data) => {
    expect(() => parseHistoryFile("a.json", JSON.stringify(data))).toThrow(
      "a.json doesn't look like Spotify streaming history",
    );
  });
});

describe("parseHistoryFile with extended history", () => {
  const path = "export/Streaming_History_Audio_2025.json";
  const parse = (rows: unknown) => parseHistoryFile(path, JSON.stringify(rows));

  it("reads each music stream, ending at the minute", () => {
    expect(
      parse([extendedRow("2025-03-01T09:15:59Z", "Sundial", "Jo Example", 5)]),
    ).toEqual([extendedStream("2025-03-01 09:15", "Sundial", "Jo Example", 5)]);
  });

  it("reads the album and whether shuffle was on, if it says", () => {
    const row = extendedRow("2025-03-01T09:15:00Z");
    const [shuffled, unknown] = parse([
      { ...row, shuffle: true },
      {
        ...row,
        ts: "2025-03-01T09:20:00Z",
        master_metadata_album_album_name: null,
        shuffle: undefined,
      },
    ]);
    expect(shuffled).toMatchObject({ album: "Night Shift", shuffle: true });
    expect(unknown).toMatchObject({ album: null, shuffle: null });
  });

  it("leaves out podcasts and audiobooks", () => {
    expect(
      parse([
        podcastRow("2025-03-01T08:00:00Z"),
        extendedRow("2025-03-01T09:15:00Z"),
        {
          ...podcastRow("2025-03-01T10:00:00Z"),
          episode_name: null,
          audiobook_title: "A Test Book",
        },
      ]),
    ).toEqual([extendedStream("2025-03-01 09:15")]);
  });

  it("leaves out streams with no artist", () => {
    expect(
      parse([
        {
          ...extendedRow("2025-03-01T09:15:00Z"),
          master_metadata_album_artist_name: null,
        },
      ]),
    ).toEqual([]);
  });

  it("leaves out exact repeats, but not streams that only share a minute", () => {
    const row = extendedRow("2025-03-01T09:15:10Z");
    expect(
      parse([row, { ...row }, { ...row, ts: "2025-03-01T09:15:40Z" }]),
    ).toEqual([
      extendedStream("2025-03-01 09:15"),
      extendedStream("2025-03-01 09:15"),
    ]);
  });

  it("leaves out repeats that only differ in shuffle", () => {
    const row = extendedRow("2025-03-01T09:15:10Z");
    expect(parse([row, { ...row, shuffle: true }])).toEqual([
      extendedStream("2025-03-01 09:15"),
    ]);
  });

  it("reads music video history the same way", () => {
    expect(
      parseHistoryFile(
        "export/Streaming_History_Video_2025.json",
        JSON.stringify([extendedRow("2025-03-01T09:15:00Z")]),
      ),
    ).toEqual([extendedStream("2025-03-01 09:15")]);
  });

  it.each([
    ["an object", extendedRow("2025-03-01T09:15:00Z")],
    ["account data's time format", [extendedRow("2025-03-01 09:15")]],
    ["no time", [{ ...extendedRow("2025-03-01T09:15:00Z"), ts: undefined }]],
    [
      "ms_played as text",
      [{ ...extendedRow("2025-03-01T09:15:00Z"), ms_played: "1000" }],
    ],
    [
      "a track name that isn't text",
      [
        {
          ...extendedRow("2025-03-01T09:15:00Z"),
          master_metadata_track_name: 1,
        },
      ],
    ],
    [
      "shuffle as text",
      [{ ...extendedRow("2025-03-01T09:15:00Z"), shuffle: "true" }],
    ],
    ["a stream that isn't an object", [null]],
  ])("rejects %s", (_, data) => {
    expect(() => parse(data)).toThrow(
      `${path} doesn't look like Spotify streaming history`,
    );
  });
});

describe("compactHistoryFile", () => {
  const path = "export/Streaming_History_Audio_2025.json";
  const rows = [
    podcastRow("2025-03-01T08:00:00Z"),
    extendedRow("2025-03-01T09:15:00Z"),
    extendedRow("2025-03-01T09:15:00Z"),
    {
      ...extendedRow("2025-03-01T09:20:00Z", "Sundial"),
      master_metadata_album_album_name: null,
      spotify_track_uri: undefined,
      shuffle: undefined,
    },
  ];
  const text = JSON.stringify(rows);

  it("keeps only music streams, once each, and the fields Statify uses", () => {
    expect(JSON.parse(compactHistoryFile(path, text))).toEqual([
      {
        ts: "2025-03-01T09:15:00Z",
        master_metadata_track_name: "Paper Lanterns",
        master_metadata_album_artist_name: "The Test Pilots",
        master_metadata_album_album_name: "Night Shift",
        spotify_track_uri: "spotify:track:0000000000000000000000",
        ms_played: 180_000,
        shuffle: false,
      },
      {
        ts: "2025-03-01T09:20:00Z",
        master_metadata_track_name: "Sundial",
        master_metadata_album_artist_name: "The Test Pilots",
        master_metadata_album_album_name: null,
        spotify_track_uri: null,
        ms_played: 180_000,
        shuffle: null,
      },
    ]);
  });

  it("reads back as the same streams", () => {
    expect(parseHistoryFile(path, compactHistoryFile(path, text))).toEqual(
      parseHistoryFile(path, text),
    );
  });

  it("leaves account data as it is", () => {
    const account = JSON.stringify([{ ...stream("2025-03-01 09:15"), x: 1 }]);
    expect(
      compactHistoryFile("export/StreamingHistory_music_0.json", account),
    ).toBe(account);
  });

  it("rejects a malformed file", () => {
    expect(() => compactHistoryFile(path, "{}")).toThrow(
      `${path} doesn't look like Spotify streaming history`,
    );
  });
});
