import { withoutSavedFile, type SavedExport } from "./saved.ts";

// Exports are kept in IndexedDB, in this browser, so they're still there next
// time. localStorage holds only a few megabytes.
const DATABASE = "statify";
const EXPORTS = "exports";
const MARKS = "sync";

let database = DATABASE;

/**
 * Keeps this person's exports apart from anyone else's in this browser. The
 * first to log in also gets the ones added here before that needed an account,
 * except any that are already in one.
 */
export async function openStorage(userId: string): Promise<void> {
  database = `${DATABASE}-${userId}`;
  const [exports, marks] = await inStores(
    "readonly",
    (stores) => [stores.exports.getAll(), stores.marks.getAll()],
    DATABASE,
  );
  const synced = new Set(
    (marks.result as SyncMark[])
      .filter(({ id, edit }) => id !== null && edit === null)
      .map(({ name }) => name),
  );
  const unclaimed = (exports.result as SavedExport[]).filter(
    ({ name }) => !synced.has(name),
  );
  if (unclaimed.length === 0) return;
  await saveExports(unclaimed);
  await inStores(
    "readwrite",
    (stores) => {
      for (const { name } of unclaimed) forget(stores, name, false);
    },
    DATABASE,
  );
}

/** How an export in this browser compares with the account's. */
export interface SyncMark {
  name: string;
  /** Its ID in the account, or null if it hasn't been there yet. */
  id: number | null;
  /** Set to something new by each change here, or null once they match. */
  edit: string | null;
  /** Whether it was removed here and has still to go from the account. */
  removed: boolean;
}

/** The exports kept in this browser. */
export async function savedExports(): Promise<SavedExport[]> {
  const request = await inStores("readonly", ({ exports }) => exports.getAll());
  return request.result as SavedExport[];
}

export async function savedExport(
  name: string,
): Promise<SavedExport | undefined> {
  const request = await inStores("readonly", ({ exports }) =>
    exports.get(name),
  );
  return request.result as SavedExport | undefined;
}

export async function savedNames(): Promise<string[]> {
  const request = await inStores("readonly", ({ exports }) =>
    exports.getAllKeys(),
  );
  return request.result as string[];
}

export function saveExports(exports: SavedExport[]): Promise<void> {
  return inStores("readwrite", (stores) => {
    for (const ex of exports) putChanged(stores, ex);
  });
}

/**
 * Forgets exports in this browser. With `everywhere`, syncing then removes
 * them from the account too. Without it, they come back.
 */
export function forgetExports(
  names: string[],
  everywhere = false,
): Promise<void> {
  return inStores("readwrite", (stores) => {
    for (const name of names) forget(stores, name, everywhere);
  });
}

/** Forgets one of an export's files, or the export if it was the last. */
export function forgetFile(
  name: string,
  fileName: string,
  everywhere = false,
): Promise<void> {
  return inStores("readwrite", (stores) => {
    const request = stores.exports.get(name);
    request.onsuccess = () => {
      if (!request.result) return;
      const rest = withoutSavedFile(request.result as SavedExport, fileName);
      if (rest.files.length > 0) putChanged(stores, rest);
      else forget(stores, name, everywhere);
    };
  });
}

export async function syncMarks(): Promise<SyncMark[]> {
  const request = await inStores("readonly", ({ marks }) => marks.getAll());
  return request.result as SyncMark[];
}

export async function editOf(name: string): Promise<string | null> {
  const request = await inStores("readonly", ({ marks }) => marks.get(name));
  return (request.result as SyncMark | undefined)?.edit ?? null;
}

export function dropMark(name: string): Promise<void> {
  return inStores("readwrite", ({ marks }) => {
    marks.delete(name);
  });
}

/** Keeps an export from the account, unless this browser's has changed. */
export function keepDownloaded(saved: SavedExport, id: number): Promise<void> {
  return inStores("readwrite", ({ exports, marks }) =>
    withMark(marks, saved.name, (mark) => {
      if (mark && (mark.edit !== null || mark.removed)) return;
      exports.put(saved);
      marks.put({ name: saved.name, id, edit: null, removed: false });
    }),
  );
}

/** Forgets an export that has gone from the account, unless it's changed. */
export function forgetSynced(name: string): Promise<void> {
  return inStores("readwrite", ({ exports, marks }) =>
    withMark(marks, name, (mark) => {
      if (mark && mark.edit !== null) return;
      exports.delete(name);
      marks.delete(name);
    }),
  );
}

/**
 * Notes that the account has an export as it was at `edit`. If it's changed
 * since, it still has to be uploaded again, or removed.
 */
export function settleUpload(
  name: string,
  edit: string | null,
  id: number,
): Promise<void> {
  return inStores("readwrite", ({ marks }) =>
    withMark(marks, name, (mark) => {
      const now = mark?.edit ?? null;
      marks.put({
        name,
        id,
        edit: now === edit ? null : now,
        removed: mark?.removed ?? false,
      });
    }),
  );
}

/** Keeps `renamed` in place of the export called `name`. */
export function renameExport(
  name: string,
  renamed: SavedExport,
): Promise<void> {
  return inStores("readwrite", (stores) => {
    stores.exports.delete(name);
    stores.marks.delete(name);
    putChanged(stores, renamed);
  });
}

interface Stores {
  exports: IDBObjectStore;
  marks: IDBObjectStore;
}

function putChanged({ exports, marks }: Stores, saved: SavedExport): void {
  exports.put(saved);
  withMark(marks, saved.name, (mark) =>
    marks.put({
      name: saved.name,
      id: mark?.id ?? null,
      edit: crypto.randomUUID(),
      removed: false,
    }),
  );
}

function forget(
  { exports, marks }: Stores,
  name: string,
  everywhere: boolean,
): void {
  exports.delete(name);
  if (!everywhere) {
    marks.delete(name);
    return;
  }
  withMark(marks, name, (mark) =>
    marks.put({ name, id: mark?.id ?? null, edit: null, removed: true }),
  );
}

function withMark(
  marks: IDBObjectStore,
  name: string,
  work: (mark: SyncMark | undefined) => void,
): void {
  const request = marks.get(name);
  request.onsuccess = () => work(request.result as SyncMark | undefined);
}

function open(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of [EXPORTS, MARKS]) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: "name" });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Does `work` in one transaction, and resolves once it's all written. */
async function inStores<T>(
  mode: IDBTransactionMode,
  work: (stores: Stores) => T,
  name = database,
): Promise<T> {
  const db = await open(name);
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction([EXPORTS, MARKS], mode);
      const result = work({
        exports: transaction.objectStore(EXPORTS),
        marks: transaction.objectStore(MARKS),
      });
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
