/**
 * One stream, from either kind of export. `endTime` is UTC to the minute:
 * "2025-11-07 23:59".
 */
export interface StreamRecord {
  endTime: string;
  artistName: string;
  trackName: string;
  msPlayed: number;
  /** Only extended history says. null if it doesn't for this stream. */
  album?: string | null;
  /**
   * Whether shuffle was on. Only extended history says, and it's null in
   * history that Statify saved before it kept this.
   */
  shuffle?: boolean | null;
}

/**
 * Where a streaming history file sits in its export. Spotify sends two kinds:
 *
 * - Account data, about the last year: StreamingHistory_music_N.json, with N
 *   from 0.
 * - Extended streaming history, the whole life of the account:
 *   Streaming_History_Audio_2023.json, then Streaming_History_Audio_2023_1.json
 *   and so on as a year fills more than one file, and the same for Video.
 */
export interface HistoryFile {
  extended: boolean;
  /**
   * The file name up to the number, e.g. "Streaming_History_Audio_2023". A
   * series' files are consecutive chunks of one timeline.
   */
  series: string;
  number: number;
  /**
   * Whether the file is part of the timeline that sets what the export covers.
   * Extended video history (music videos and video podcasts) runs alongside
   * the audio, so it isn't.
   */
  timeline: boolean;
}

// Only exact names count, so a "StreamingHistory_music_3 (1).json" left by
// downloading twice is ignored
const ACCOUNT_FILE = /^(StreamingHistory_music)_(\d+)\.json$/;
// The year can be a range, like "2014-2016", in older exports
const EXTENDED_FILE =
  /^(Streaming_History_(Audio|Video)_\d{4}(?:-\d{4})?)(?:_(\d+))?\.json$/;
const END_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/** Splits "2026-09/StreamingHistory_music_0.json" into folder and file name. */
export function splitPath(path: string): { folder: string; fileName: string } {
  const slash = path.lastIndexOf("/");
  return {
    folder: path.slice(0, Math.max(slash, 0)),
    fileName: path.slice(slash + 1),
  };
}

/** Where a streaming history file sits, or null for any other file. */
export function historyFile(fileName: string): HistoryFile | null {
  const account = ACCOUNT_FILE.exec(fileName);
  if (account) {
    return {
      extended: false,
      series: account[1],
      number: Number(account[2]),
      timeline: true,
    };
  }
  const extended = EXTENDED_FILE.exec(fileName);
  if (extended) {
    return {
      extended: true,
      series: extended[1],
      number: Number(extended[3] ?? 0),
      timeline: extended[2] === "Audio",
    };
  }
  return null;
}

/** The name of file `number` in `file`'s series. */
export function historyFileName(file: HistoryFile, number: number): string {
  if (!file.extended) return `${file.series}_${number}.json`;
  return number === 0 ? `${file.series}.json` : `${file.series}_${number}.json`;
}

/**
 * Orders an export's files: the timeline in order, then any others, since
 * extended Audio sorts before Video.
 */
export function compareHistoryFiles(a: HistoryFile, b: HistoryFile): number {
  return (
    (a.series < b.series ? -1 : a.series > b.series ? 1 : 0) ||
    a.number - b.number
  );
}

/**
 * The music streams in a streaming history file. Throws if it isn't one, or
 * isn't Spotify's format.
 */
export function parseHistoryFile(path: string, text: string): StreamRecord[] {
  const { fileName } = splitPath(path);
  if (historyFile(fileName)?.extended) {
    return extendedRows(path, text).map((row) => ({
      // ts is when the stream ended, to the second
      endTime: row.ts.slice(0, 16).replace("T", " "),
      artistName: row.master_metadata_album_artist_name,
      trackName: row.master_metadata_track_name,
      msPlayed: row.ms_played,
      album: row.master_metadata_album_album_name,
      shuffle: row.shuffle,
    }));
  }
  return listIn(path, text).map((item: unknown, i) => {
    if (!isStreamRecord(item)) throw malformed(path, i);
    const { endTime, artistName, trackName, msPlayed } = item;
    return { endTime, artistName, trackName, msPlayed };
  });
}

/**
 * A streaming history file cut down to what Statify keeps. An extended one
 * holds things like IP addresses and devices, and is mostly podcasts for some
 * people, so only music streams are kept, with their time, track, artist,
 * album, Spotify ID, length and whether shuffle was on. It's still a valid
 * file of its kind. Account data files are small and hold nothing else, so
 * they're kept as they are.
 */
export function compactHistoryFile(path: string, text: string): string {
  return historyFile(splitPath(path).fileName)?.extended
    ? JSON.stringify(extendedRows(path, text))
    : text;
}

function isStreamRecord(item: unknown): item is StreamRecord {
  if (typeof item !== "object" || item === null) return false;
  const { endTime, artistName, trackName, msPlayed } = item as Record<
    string,
    unknown
  >;
  return (
    typeof endTime === "string" &&
    END_TIME.test(endTime) &&
    typeof artistName === "string" &&
    typeof trackName === "string" &&
    typeof msPlayed === "number" &&
    Number.isFinite(msPlayed)
  );
}

/** A music stream in an extended streaming history file. */
interface ExtendedRow {
  ts: string; // UTC, when it ended: "2025-11-07T23:59:30Z"
  master_metadata_track_name: string;
  master_metadata_album_artist_name: string;
  master_metadata_album_album_name: string | null;
  spotify_track_uri: string | null;
  ms_played: number;
  shuffle: boolean | null;
}

/**
 * The music streams in an extended streaming history file, with only the
 * fields Statify keeps. Podcasts and audiobooks have no track name, so they're
 * left out. Spotify sometimes repeats a stream exactly, so repeats are too.
 */
function extendedRows(path: string, text: string): ExtendedRow[] {
  const rows: ExtendedRow[] = [];
  const seen = new Set<string>();
  listIn(path, text).forEach((item: unknown, i) => {
    if (typeof item !== "object" || item === null) throw malformed(path, i);
    const fields = item as Record<string, unknown>;
    const { ts, ms_played, shuffle = null } = fields;
    const track = optionalText(fields.master_metadata_track_name);
    const artist = optionalText(fields.master_metadata_album_artist_name);
    const album = optionalText(fields.master_metadata_album_album_name);
    const uri = optionalText(fields.spotify_track_uri);
    if (
      typeof ts !== "string" ||
      !TS.test(ts) ||
      typeof ms_played !== "number" ||
      !Number.isFinite(ms_played) ||
      (shuffle !== null && typeof shuffle !== "boolean") ||
      track === undefined ||
      artist === undefined ||
      album === undefined ||
      uri === undefined
    ) {
      throw malformed(path, i);
    }
    if (track === null || artist === null) return;
    const row = {
      ts,
      master_metadata_track_name: track,
      master_metadata_album_artist_name: artist,
      master_metadata_album_album_name: album,
      spotify_track_uri: uri,
      ms_played,
    };
    // Without shuffle, since some repeats differ in it
    const key = JSON.stringify(row);
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ ...row, shuffle });
  });
  return rows;
}

/** Text, null if missing, or undefined if it's anything else. */
function optionalText(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function listIn(path: string, text: string): unknown[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${path} isn't valid JSON`);
  }
  if (!Array.isArray(data)) {
    throw new Error(
      `${path} doesn't look like Spotify streaming history: it isn't a list of streams`,
    );
  }
  return data;
}

function malformed(path: string, i: number): Error {
  return new Error(
    `${path} doesn't look like Spotify streaming history: stream ${i + 1} is malformed`,
  );
}
