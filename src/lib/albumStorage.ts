// A copy of the real albums is kept in this browser, apart from the exports as
// it's the same for everyone who logs in here.
const DATABASE = "statify-albums";
const STORE = "albums";
const KEY = "latest";

/** The real albums as the database has them. */
export interface PackedAlbums {
  content: string; // see pack
  updated_at: string;
}

export async function savedAlbums(): Promise<PackedAlbums | null> {
  const found = await inStore("readonly", (store) => store.get(KEY));
  return (found as PackedAlbums | undefined) ?? null;
}

export async function saveAlbums(albums: PackedAlbums): Promise<void> {
  await inStore("readwrite", (store) => store.put(albums, KEY));
}

async function inStore(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest,
): Promise<unknown> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
