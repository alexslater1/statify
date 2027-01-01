import { describe, expect, it } from "vitest";
import {
  daily,
  dailyExtended,
  extendedFile,
  historyFile,
  podcastRow,
  stream,
} from "../../test/fixtures.ts";
import { loadExports, withoutFile } from "./exports.ts";

describe("loadExports", () => {
  it("makes one export per folder, in folder order", () => {
    const exports = loadExports([
      historyFile("2026-09", 0, daily("2025-09-20", "2025-09-21")),
      historyFile("2025-11", 0, daily("2024-11-06", "2024-11-07")),
    ]);
    expect(exports.map((ex) => ex.name)).toEqual(["2025-11", "2026-09"]);
  });

  it("joins a folder's files in number order", () => {
    const [ex] = loadExports([
      historyFile("export", 1, daily("2025-02-01", "2025-02-28")),
      historyFile("export", 0, daily("2025-01-01", "2025-01-31")),
    ]);
    expect(ex.records).toEqual(daily("2025-01-01", "2025-02-28"));
    expect(ex.spans).toEqual([
      { from: "2025-01-01 12:00", to: "2025-02-28 12:00" },
    ]);
    expect(ex.missingFiles).toEqual([]);
  });

  it("finds the first and last stream in a file that isn't in order", () => {
    const [ex] = loadExports([
      historyFile("export", 0, [
        stream("2025-01-05 10:00"),
        stream("2025-01-01 08:00"),
        stream("2025-01-03 23:59"),
      ]),
    ]);
    expect(ex).toMatchObject({
      from: "2025-01-01 08:00",
      to: "2025-01-05 10:00",
    });
  });

  it("splits the coverage where a file is missing from the middle", () => {
    const [ex] = loadExports([
      historyFile("export", 0, daily("2025-01-01", "2025-01-31")),
      historyFile("export", 1, daily("2025-02-01", "2025-02-28")),
      historyFile("export", 3, daily("2025-04-01", "2025-04-30")),
    ]);
    expect(ex.missingFiles).toEqual(["StreamingHistory_music_2.json"]);
    expect(ex.spans).toEqual([
      { from: "2025-01-01 12:00", to: "2025-02-28 12:00" },
      { from: "2025-04-01 12:00", to: "2025-04-30 12:00" },
    ]);
    expect(ex).toMatchObject({
      from: "2025-01-01 12:00",
      to: "2025-04-30 12:00",
    });
    expect(ex.records).toHaveLength(31 + 28 + 30);
  });

  it("describes each file", () => {
    const [ex] = loadExports([
      historyFile("export", 3, daily("2025-04-01", "2025-04-30")),
      historyFile("export", 0, [
        stream("2025-01-05 10:00"),
        stream("2025-01-01 08:00"),
      ]),
      historyFile("export", 1, []),
    ]);
    expect(ex.files).toEqual([
      {
        name: "StreamingHistory_music_0.json",
        from: "2025-01-01 08:00",
        to: "2025-01-05 10:00",
        streams: 2,
      },
      {
        name: "StreamingHistory_music_3.json",
        from: "2025-04-01 12:00",
        to: "2025-04-30 12:00",
        streams: 30,
      },
    ]);
  });

  it("lists every missing file", () => {
    const [ex] = loadExports([
      historyFile("export", 0, daily("2025-01-01", "2025-01-02")),
      historyFile("export", 3, daily("2025-04-01", "2025-04-02")),
    ]);
    expect(ex.missingFiles).toEqual([
      "StreamingHistory_music_1.json",
      "StreamingHistory_music_2.json",
    ]);
  });

  it("ignores other files without reading them, and empty files", () => {
    const [ex] = loadExports([
      historyFile("export", 0, daily("2025-01-01", "2025-01-02")),
      { path: "export/StreamingHistory_music_0 (1).json", text: "not JSON" },
      { path: "export/Payments.json", text: "not JSON" },
      historyFile("export", 1, []),
    ]);
    expect(ex.records).toEqual(daily("2025-01-01", "2025-01-02"));
    expect(ex.missingFiles).toEqual([]);
  });

  it("skips a folder with no streams", () => {
    expect(loadExports([historyFile("empty", 0, [])])).toEqual([]);
    expect(loadExports([{ path: "export/Payments.json", text: "{}" }])).toEqual(
      [],
    );
  });

  it("makes one export from files with no folder", () => {
    const exports = loadExports([
      {
        path: "StreamingHistory_music_0.json",
        text: JSON.stringify(daily("2025-01-01", "2025-01-02")),
      },
    ]);
    expect(exports.map((ex) => ex.name)).toEqual([""]);
  });

  it("names an export by its whole folder path", () => {
    const [ex] = loadExports([
      historyFile(
        "data/2026-09 - Spotify Account Data",
        0,
        daily("2025-01-01", "2025-01-01"),
      ),
    ]);
    expect(ex.name).toBe("data/2026-09 - Spotify Account Data");
  });

  it("stops at a history file that isn't Spotify's format", () => {
    expect(() =>
      loadExports([
        { path: "export/StreamingHistory_music_0.json", text: "{}" },
      ]),
    ).toThrow(
      "export/StreamingHistory_music_0.json doesn't look like Spotify streaming history",
    );
  });
});

describe("withoutFile", () => {
  const files = [
    historyFile("export", 0, daily("2025-01-01", "2025-01-31")),
    historyFile("export", 1, daily("2025-02-01", "2025-02-28")),
    historyFile("export", 2, daily("2025-03-01", "2025-03-31")),
  ];
  const [ex] = loadExports(files);

  const name = (n: number) => `StreamingHistory_music_${n}.json`;

  it.each([0, 1, 2])(
    "gives what loading the other files would, without file %d",
    (n) => {
      const [expected] = loadExports(files.filter((_, i) => i !== n));
      expect(withoutFile(ex, name(n))).toEqual(expected);
    },
  );

  it("leaves a hole where a file from the middle was", () => {
    const rest = withoutFile(ex, name(1))!;
    expect(rest.missingFiles).toEqual([name(1)]);
    expect(rest.spans).toEqual([
      { from: "2025-01-01 12:00", to: "2025-01-31 12:00" },
      { from: "2025-03-01 12:00", to: "2025-03-31 12:00" },
    ]);
  });

  it("keeps the rest of an export that already has a hole", () => {
    const [holey] = loadExports([files[0], files[2]]);
    const [expected] = loadExports([files[0]]);
    expect(withoutFile(holey, name(2))).toEqual(expected);
  });

  it("changes nothing for a file it doesn't have", () => {
    expect(withoutFile(ex, name(5))).toEqual(ex);
  });

  it("gives null for the only file", () => {
    const [single] = loadExports([files[0]]);
    expect(withoutFile(single, name(0))).toBeNull();
  });

  it("works on extended history", () => {
    const extended = [
      extendedFile(
        "export",
        "Audio_2025",
        dailyExtended("2025-01-01", "2025-01-31"),
      ),
      extendedFile(
        "export",
        "Audio_2025_1",
        dailyExtended("2025-02-01", "2025-02-28"),
      ),
      extendedFile(
        "export",
        "Video_2025",
        dailyExtended("2025-01-10", "2025-01-10"),
      ),
    ];
    const [whole] = loadExports(extended);
    for (const [i, file] of extended.entries()) {
      const [expected] = loadExports(extended.filter((_, j) => j !== i));
      expect(withoutFile(whole, file.path.slice("export/".length))).toEqual(
        expected,
      );
    }
  });
});

describe("loadExports with extended history", () => {
  const audio2024 = extendedFile(
    "export",
    "Audio_2024",
    dailyExtended("2024-12-01", "2024-12-31"),
  );
  const audio2025 = extendedFile(
    "export",
    "Audio_2025",
    dailyExtended("2025-01-01", "2025-01-31"),
  );
  const audio2025n1 = extendedFile(
    "export",
    "Audio_2025_1",
    dailyExtended("2025-02-01", "2025-02-28"),
  );
  const audio2025n2 = extendedFile(
    "export",
    "Audio_2025_2",
    dailyExtended("2025-03-01", "2025-03-31"),
  );
  const video = extendedFile(
    "export",
    "Video_2025",
    dailyExtended("2025-01-15", "2025-01-15", "Sundial"),
  );

  it("makes one export of the audio and video files, in order", () => {
    const [ex] = loadExports([video, audio2025n1, audio2025, audio2024]);
    expect(ex).toMatchObject({
      name: "export",
      extended: true,
      from: "2024-12-01 12:00",
      to: "2025-02-28 12:00",
      spans: [{ from: "2024-12-01 12:00", to: "2025-02-28 12:00" }],
      missingFiles: [],
    });
    expect(ex.files.map((f) => f.name)).toEqual([
      "Streaming_History_Audio_2024.json",
      "Streaming_History_Audio_2025.json",
      "Streaming_History_Audio_2025_1.json",
      "Streaming_History_Video_2025.json",
    ]);
    expect(ex.records).toMatchObject([
      ...daily("2024-12-01", "2025-02-28"),
      ...daily("2025-01-15", "2025-01-15", "Sundial"),
    ]);
  });

  it("splits the coverage where a file is missing from a year", () => {
    const [ex] = loadExports([audio2024, audio2025, audio2025n2]);
    expect(ex.missingFiles).toEqual(["Streaming_History_Audio_2025_1.json"]);
    expect(ex.spans).toEqual([
      { from: "2024-12-01 12:00", to: "2025-01-31 12:00" },
      { from: "2025-03-01 12:00", to: "2025-03-31 12:00" },
    ]);
  });

  it("takes the coverage from video history only when there's no audio", () => {
    const [withAudio] = loadExports([audio2025n1, video]);
    expect(withAudio.spans).toEqual([
      { from: "2025-02-01 12:00", to: "2025-02-28 12:00" },
    ]);
    const [videoOnly] = loadExports([video]);
    expect(videoOnly.spans).toEqual([
      { from: "2025-01-15 12:00", to: "2025-01-15 12:00" },
    ]);
  });

  it("keeps account data in the same folder as a separate export", () => {
    const exports = loadExports([
      audio2025,
      historyFile("export", 0, daily("2025-06-01", "2025-06-30")),
    ]);
    expect(exports.map((ex) => [ex.name, ex.extended])).toEqual([
      ["export", false],
      ["export", true],
    ]);
  });

  it("ignores files with no music", () => {
    const [ex] = loadExports([
      audio2025,
      extendedFile("export", "Video_2025", [
        podcastRow("2025-01-15T12:00:00Z"),
      ]),
    ]);
    expect(ex.files.map((f) => f.name)).toEqual([
      "Streaming_History_Audio_2025.json",
    ]);
  });
});
