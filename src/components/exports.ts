import { useCallback, useEffect, useRef, useState } from "react";
import { countOf, formatList } from "../lib/format.ts";
import {
  describePicked,
  readHistoryFiles,
  type PickedFile,
} from "../lib/input.ts";
import { addExports, openSaved, type SavedExport } from "../lib/saved.ts";
import { withoutFile, type Export } from "../lib/spotify/exports.ts";
import {
  forgetExports,
  forgetFile,
  saveExports,
  savedExports,
} from "../lib/storage.ts";

/** How the last change went, to show the user. */
export interface Notice {
  error: boolean;
  text: string;
}

export interface Exports {
  /** null until the exports kept in this browser are open. */
  exports: Export[] | null;
  /** What's being read, while files are being added. */
  reading: string | null;
  notice: Notice | null;
  add(picked: PickedFile[]): void;
  remove(name: string): void;
  /**
   * Removes one streaming history file from an export, and the export with
   * its last file.
   */
  removeFile(name: string, fileName: string): void;
  /** Whether changes here reach the owner's other devices. */
  synced: boolean;
  /** Goes up each time a change has been kept in this browser. */
  changes: number;
  /** Shows what's in this browser's storage, after syncing has changed it. */
  reopen(): Promise<void>;
}

/**
 * The exports the user has added, kept in this browser so they're still there
 * next time. Adds happen one at a time: files chosen while others are being
 * read, or before the saved exports are open, are ignored. With `synced`,
 * exports removed here are removed from the owner's account too.
 */
export function useExports(synced: boolean): Exports {
  const [exports, setExports] = useState<Export[] | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [changes, setChanges] = useState(0);
  // Read by adds after they've waited for files, so they see any removals
  const current = useRef<Export[]>([]);
  const busy = useRef(true);

  const show = useCallback((next: Export[]) => {
    current.current = next;
    setExports(next);
  }, []);

  const showSaved = useCallback(
    (saved: SavedExport[]) => {
      const { exports, broken } = openSaved(saved);
      show(exports);
      if (broken.length === 0) return;
      forgetExports(broken).catch(() => {});
      const them = broken.length === 1 ? "it" : "them";
      setNotice({
        error: true,
        text: `Couldn't open ${formatList(broken)} from this browser's storage, so Statify removed ${them}. You can add ${them} again.`,
      });
    },
    [show],
  );

  useEffect(() => {
    let open = true;
    savedExports()
      .catch(() => [])
      .then((saved) => {
        if (!open) return;
        showSaved(saved);
        busy.current = false;
      });
    return () => {
      open = false;
    };
  }, [showSaved]);

  const reopen = useCallback(async () => {
    let saved: SavedExport[];
    let before: Export[];
    do {
      before = current.current;
      saved = await savedExports();
      // Something added or removed meanwhile might not be in what was read
    } while (current.current !== before);
    showSaved(saved);
  }, [showSaved]);

  const add = useCallback(
    async (picked: PickedFile[]) => {
      if (busy.current || picked.length === 0) return;
      busy.current = true;
      const what = describePicked(picked);
      setReading(what);
      setNotice(null);
      try {
        const files = await readHistoryFiles(picked);
        const added = addExports(current.current, files);
        const changed = [...added.exports, ...added.updated];
        if (changed.length === 0) {
          setNotice(
            added.duplicates > 0
              ? {
                  error: false,
                  text: `Everything in ${what} is already added.`,
                }
              : {
                  error: true,
                  text: `There's no Spotify streaming history in ${what}. Statify reads the music streaming history in Spotify's Account data and Extended streaming history exports.`,
                },
          );
          return;
        }
        const updated = new Map(added.updated.map((ex) => [ex.name, ex]));
        show([
          ...current.current.map((ex) => updated.get(ex.name) ?? ex),
          ...added.exports,
        ]);
        const names = formatList(added.updated.map((ex) => ex.name));
        let text =
          added.exports.length === 0
            ? `Updated ${names} from ${what}`
            : `Added ${countOf(added.exports.length, "export")} from ${what}`;
        if (added.exports.length > 0 && names) text += `, and updated ${names}`;
        if (added.duplicates > 0) {
          text += `. ${countOf(added.duplicates, "other")} ${added.duplicates === 1 ? "was" : "were"} already added`;
        }
        try {
          await saveExports(added.saved);
          setNotice({ error: false, text: `${text}.` });
        } catch {
          const them = changed.length === 1 ? "it" : "them";
          setNotice({
            error: true,
            text: `${text}, but couldn't keep ${them} in this browser, so you'll need to add ${them} again next time.`,
          });
        }
      } catch (e) {
        // Say what's wrong with the files, but not the browser's own wording
        const problem =
          e instanceof Error && !(e instanceof DOMException)
            ? e.message
            : `Couldn't read ${what}`;
        setNotice({ error: true, text: `${problem}, so nothing was added.` });
      } finally {
        busy.current = false;
        setReading(null);
        setChanges((n) => n + 1);
      }
    },
    [show],
  );

  const remove = useCallback(
    (name: string) => {
      show(current.current.filter((ex) => ex.name !== name));
      setNotice({ error: false, text: `Removed ${name}.` });
      forgetExports([name], synced).then(
        () => setChanges((n) => n + 1),
        () =>
          setNotice({
            error: true,
            text: `Removed ${name}, but couldn't delete it from this browser's storage, so it'll be back next time.`,
          }),
      );
    },
    [show, synced],
  );

  const removeFile = useCallback(
    (name: string, file: string) => {
      const ex = current.current.find((e) => e.name === name);
      if (!ex) return;
      const rest = withoutFile(ex, file);
      show(
        rest
          ? current.current.map((e) => (e === ex ? rest : e))
          : current.current.filter((e) => e !== ex),
      );
      setNotice({
        error: false,
        text: rest
          ? `Removed ${file} from ${name}.`
          : `Removed ${file}, the last file in ${name}, so the export is gone too.`,
      });
      // Without its last file, the whole export goes
      (rest
        ? forgetFile(name, file, synced)
        : forgetExports([name], synced)
      ).then(
        () => setChanges((n) => n + 1),
        () =>
          setNotice({
            error: true,
            text: `Removed ${file} from ${name}, but couldn't delete it from this browser's storage, so it'll be back next time.`,
          }),
      );
    },
    [show, synced],
  );

  return {
    exports,
    reading,
    notice,
    add,
    remove,
    removeFile,
    synced,
    changes,
    reopen,
  };
}
