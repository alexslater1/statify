import {
  compareHistoryFiles,
  historyFile,
  historyFileName,
  parseHistoryFile,
  splitPath,
  type HistoryFile,
  type StreamRecord,
} from "./files.ts";

/** A file from a Spotify data export, from a zip, a folder or loose files. */
export interface InputFile {
  path: string;
  text: string;
}

/** A stretch of time between two UTC endTimes, both included. */
export interface Range {
  from: string;
  to: string;
}

/** One streaming history file in an export. */
export interface ExportFile {
  name: string; // e.g. "StreamingHistory_music_0.json"
  from: string; // first endTime
  to: string; // last endTime
  streams: number;
}

/**
 * A Spotify export: the streaming history files of one kind in one folder,
 * either account data or extended streaming history.
 */
export interface Export {
  name: string; // the folder
  extended: boolean;
  records: StreamRecord[];
  from: string; // first endTime
  to: string; // last endTime
  /**
   * The stretches it covers. Files are consecutive chunks of one timeline, so
   * a missing file splits it.
   */
  spans: Range[];
  /** Files missing from the middle, e.g. StreamingHistory_music_2.json. */
  missingFiles: string[];
  files: ExportFile[]; // in order, leaving out empty ones
}

interface Part {
  file: HistoryFile;
  name: string;
  records: StreamRecord[];
}

/**
 * One export per folder and kind of streaming history file, ordered by folder,
 * then account data first. Other files are ignored without being parsed, and
 * so are files with no music streams. Files with no folder are named "".
 */
export function loadExports(files: InputFile[]): Export[] {
  const groups = new Map<
    string,
    { folder: string; extended: boolean; parts: Part[] }
  >();
  for (const { path, text } of files) {
    const { folder, fileName } = splitPath(path);
    const file = historyFile(fileName);
    if (file === null) continue;
    const records = parseHistoryFile(path, text);
    if (records.length === 0) continue;
    const key = `${file.extended}/${folder}`;
    let group = groups.get(key);
    if (!group) {
      groups.set(key, (group = { folder, extended: file.extended, parts: [] }));
    }
    group.parts.push({ file, name: fileName, records });
  }
  return [...groups.values()]
    .sort(
      (a, b) =>
        compare(a.folder, b.folder) || Number(a.extended) - Number(b.extended),
    )
    .map(({ folder, parts }) => buildExport(folder, parts));
}

/**
 * The export without file `name`, as loadExports would give it without that
 * file, or null if it was the only one. A file from the middle leaves a hole,
 * just like a missing one.
 */
export function withoutFile(ex: Export, name: string): Export | null {
  // `records` holds each file's streams in turn, in file order
  const parts: Part[] = [];
  let start = 0;
  for (const file of ex.files) {
    const end = start + file.streams;
    if (file.name !== name) {
      parts.push({
        file: historyFile(file.name)!,
        name: file.name,
        records: ex.records.slice(start, end),
      });
    }
    start = end;
  }
  return parts.length > 0 ? buildExport(ex.name, parts) : null;
}

function buildExport(name: string, unordered: Part[]): Export {
  const parts = [...unordered].sort((a, b) =>
    compareHistoryFiles(a.file, b.file),
  );
  // Only the timeline sets what the export covers, if it has one
  let timeline = parts.filter((p) => p.file.timeline);
  if (timeline.length === 0) timeline = parts;
  const spans: Range[] = [];
  const missingFiles: string[] = [];
  let from = earliest(timeline[0].records);
  for (let i = 1; i < timeline.length; i++) {
    const before = timeline[i - 1];
    const after = timeline[i];
    // A new series, like the next year, carries straight on
    if (
      after.file.series !== before.file.series ||
      after.file.number === before.file.number + 1
    ) {
      continue;
    }
    for (let n = before.file.number + 1; n < after.file.number; n++) {
      missingFiles.push(historyFileName(before.file, n));
    }
    spans.push({ from, to: latest(before.records) });
    from = earliest(after.records);
  }
  spans.push({ from, to: latest(timeline[timeline.length - 1].records) });
  return {
    name,
    extended: parts[0].file.extended,
    records: parts.flatMap((p) => p.records),
    from: spans[0].from,
    to: spans[spans.length - 1].to,
    spans,
    missingFiles,
    files: parts.map((p) => ({
      name: p.name,
      from: earliest(p.records),
      to: latest(p.records),
      streams: p.records.length,
    })),
  };
}

function earliest(records: StreamRecord[]): string {
  return records.reduce(
    (min, r) => (r.endTime < min ? r.endTime : min),
    records[0].endTime,
  );
}

function latest(records: StreamRecord[]): string {
  return records.reduce(
    (max, r) => (r.endTime > max ? r.endTime : max),
    records[0].endTime,
  );
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
