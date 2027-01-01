import { toLocal } from "./dates.ts";
import { formatMonth } from "./format.ts";
import { loadExports, type Export, type InputFile } from "./spotify/exports.ts";
import { historyFile, splitPath } from "./spotify/files.ts";

/**
 * An export as kept in the browser: its streaming history files, in a folder
 * named after it, so loadExports opens it under the same name.
 */
export interface SavedExport {
  name: string;
  files: InputFile[];
}

/** What some added files held. */
export interface Added {
  exports: Export[]; // the new ones, each with a name of its own
  /**
   * Exports already added that the files hold in more detail, to go in place
   * of those with the same names.
   */
  updated: Export[];
  saved: SavedExport[]; // the new and updated ones, to keep
  duplicates: number; // exports already added, so left out
}

/**
 * The exports in `files` that aren't in `current` yet. Each is named after
 * its folder, or if it wasn't in one, the month it ends ("Nov 2025 export" or
 * "Nov 2025 extended history"), which is about when it was requested. " (2)"
 * and so on is added if the name is taken. Throws if a history file is
 * malformed, so nothing is added from a broken export.
 *
 * An export that's already added updates the one there if that was saved
 * before Statify kept whether shuffle was on.
 */
export function addExports(current: Export[], files: InputFile[]): Added {
  const known = [...current];
  const names = new Set(current.map((ex) => ex.name));
  const added: Added = { exports: [], updated: [], saved: [], duplicates: 0 };
  const keep = (found: Export, name: string) =>
    added.saved.push({
      name,
      files: files.flatMap(({ path, text }) => {
        const { folder, fileName } = splitPath(path);
        return folder === found.name &&
          historyFile(fileName)?.extended === found.extended
          ? [{ path: `${name}/${fileName}`, text }]
          : [];
      }),
    });
  for (const found of loadExports(files)) {
    const same = known.findIndex((ex) => sameStreams(ex, found));
    if (same >= 0) {
      const { name } = known[same];
      if (lacksShuffle(known[same]) && !lacksShuffle(found)) {
        const ex = { ...found, name };
        known[same] = ex;
        added.updated.push(ex);
        keep(found, name);
      } else {
        added.duplicates++;
      }
      continue;
    }
    const month = formatMonth(toLocal(found.to).day.slice(0, 7));
    const name = unusedName(
      found.name ||
        `${month} ${found.extended ? "extended history" : "export"}`,
      names,
    );
    const ex = { ...found, name };
    names.add(name);
    known.push(ex);
    added.exports.push(ex);
    keep(found, name);
  }
  return added;
}

/**
 * Whether it's extended history saved before Statify kept whether shuffle was
 * on. Adding the same export again fills it in.
 */
export function lacksShuffle({ extended, records }: Export): boolean {
  return extended && records.some((r) => typeof r.shuffle !== "boolean");
}

/**
 * Opens the exports kept in the browser. Any that no longer open are left out
 * and named in `broken`, so one bad export doesn't lose the rest.
 */
export function openSaved(saved: SavedExport[]): {
  exports: Export[];
  broken: string[];
} {
  const exports: Export[] = [];
  const broken: string[] = [];
  for (const { name, files } of saved) {
    try {
      const [ex] = loadExports(files);
      if (ex?.name !== name) throw new Error();
      exports.push(ex);
    } catch {
      broken.push(name);
    }
  }
  return { exports, broken };
}

/** `saved` without its file `fileName`. */
export function withoutSavedFile(
  saved: SavedExport,
  fileName: string,
): SavedExport {
  return {
    ...saved,
    files: saved.files.filter(
      ({ path }) => splitPath(path).fileName !== fileName,
    ),
  };
}

function sameStreams(a: Export, b: Export): boolean {
  return (
    a.records.length === b.records.length &&
    a.records.every((r, i) => {
      const s = b.records[i];
      return (
        r.endTime === s.endTime &&
        r.artistName === s.artistName &&
        r.trackName === s.trackName &&
        r.msPlayed === s.msPlayed
      );
    })
  );
}

function unusedName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) {
    if (!taken.has(`${name} (${n})`)) return `${name} (${n})`;
  }
}
