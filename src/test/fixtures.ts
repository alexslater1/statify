// Made-up listening data for tests. Never put real exports here.
import { strToU8, zipSync } from "fflate";
import type { InputFile } from "../lib/spotify/exports.ts";
import type { StreamRecord } from "../lib/spotify/files.ts";

/** A three-minute stream ending at `endTime` (UTC, "YYYY-MM-DD HH:MM"). */
export function stream(
  endTime: string,
  trackName = "Paper Lanterns",
  artistName = "The Test Pilots",
  msPlayed = 180_000,
): StreamRecord {
  return { endTime, artistName, trackName, msPlayed };
}

/** What an extendedRow at `endTime` is read as. */
export function extendedStream(
  endTime: string,
  ...rest: [trackName?: string, artistName?: string, msPlayed?: number]
): StreamRecord {
  return { ...stream(endTime, ...rest), album: "Night Shift", shuffle: false };
}

/**
 * Three-minute streams of `tracks` from an album, one after another, the first
 * ending at `endTime`.
 */
export function albumStreams(
  endTime: string,
  tracks: string[],
  { album = "Night Shift", shuffle = false, artist = "The Test Pilots" } = {},
): StreamRecord[] {
  const start = Date.parse(`${endTime.replace(" ", "T")}Z`);
  return tracks.map((track, i) => ({
    ...stream(
      new Date(start + i * 180_000)
        .toISOString()
        .slice(0, 16)
        .replace("T", " "),
      track,
      artist,
    ),
    album,
    shuffle,
  }));
}

/** A stream at noon UTC each day from `first` to `last` ("YYYY-MM-DD"). */
export function daily(
  first: string,
  last: string,
  trackName?: string,
): StreamRecord[] {
  const records: StreamRecord[] = [];
  const end = new Date(`${last}T12:00Z`);
  for (
    const day = new Date(`${first}T12:00Z`);
    day <= end;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    records.push(stream(`${day.toISOString().slice(0, 10)} 12:00`, trackName));
  }
  return records;
}

/** StreamingHistory_music_`n`.json in `folder`. */
export function historyFile(
  folder: string,
  n: number,
  records: StreamRecord[],
): InputFile {
  return {
    path: `${folder}/StreamingHistory_music_${n}.json`,
    text: JSON.stringify(records),
  };
}

/** A zip of `files`, like the one Spotify sends. */
export function zipOf(files: InputFile[]): Uint8Array {
  return zipSync(
    Object.fromEntries(files.map(({ path, text }) => [path, strToU8(text)])),
  );
}

/**
 * A three-minute stream in extended streaming history, ending at `ts` (UTC,
 * "YYYY-MM-DDTHH:MM:SSZ"), with every field Spotify includes.
 */
export function extendedRow(
  ts: string,
  trackName = "Paper Lanterns",
  artistName = "The Test Pilots",
  msPlayed = 180_000,
) {
  return {
    ts,
    platform: "linux",
    ms_played: msPlayed,
    conn_country: "GB",
    ip_addr: "192.0.2.1",
    master_metadata_track_name: trackName,
    master_metadata_album_artist_name: artistName,
    master_metadata_album_album_name: "Night Shift",
    spotify_track_uri: "spotify:track:0000000000000000000000",
    episode_name: null,
    episode_show_name: null,
    spotify_episode_uri: null,
    audiobook_title: null,
    audiobook_uri: null,
    audiobook_chapter_uri: null,
    audiobook_chapter_title: null,
    reason_start: "trackdone",
    reason_end: "trackdone",
    shuffle: false,
    skipped: false,
    offline: false,
    offline_timestamp: null,
    incognito_mode: false,
  };
}

/** A podcast episode in extended streaming history, ending at `ts`. */
export function podcastRow(ts: string) {
  return {
    ...extendedRow(ts),
    master_metadata_track_name: null,
    master_metadata_album_artist_name: null,
    master_metadata_album_album_name: null,
    spotify_track_uri: null,
    episode_name: "Episode One",
    episode_show_name: "The Test Show",
    spotify_episode_uri: "spotify:episode:0000000000000000000000",
  };
}

/** Extended rows at noon UTC each day from `first` to `last`. */
export function dailyExtended(
  first: string,
  last: string,
  trackName?: string,
): ReturnType<typeof extendedRow>[] {
  return daily(first, last).map(({ endTime }) =>
    extendedRow(`${endTime.replace(" ", "T")}:30Z`, trackName),
  );
}

/**
 * Streaming_History_`name`.json in `folder`, where `name` is like
 * "Audio_2025" or "Video_2025_1".
 */
export function extendedFile(
  folder: string,
  name: string,
  rows: object[],
): InputFile {
  return {
    path: `${folder}/Streaming_History_${name}.json`,
    text: JSON.stringify(rows),
  };
}
