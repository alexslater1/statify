import { addExports, openSaved, type SavedExport } from "./saved.ts";
import {
  dropMark,
  editOf,
  forgetSynced,
  keepDownloaded,
  renameExport,
  savedExport,
  savedExports,
  savedNames,
  settleUpload,
  syncMarks,
  type SyncMark,
} from "./storage.ts";

/** An export in the account. One that's replaced gets a new ID. */
export interface RemoteExport {
  id: number;
  name: string;
}

/** Where exports are kept so that every device has them. */
export interface Account {
  list(): Promise<RemoteExport[]>;
  download(remote: RemoteExport): Promise<SavedExport>;
  /** Adds an export, in place of any with its name, and returns its ID. */
  upload(saved: SavedExport): Promise<number>;
  remove(id: number): Promise<void>;
}

/** What has to happen for this browser and the account to match. */
export interface SyncPlan {
  download: RemoteExport[];
  upload: string[];
  /** Names used for an export in both, which may not be the same export. */
  compare: RemoteExport[];
  /** Removed on another device, so they go from this browser too. */
  removeHere: string[];
  /** Removed in this browser, so they go from the account too. */
  removeThere: RemoteExport[];
  /** Removed in this browser and already gone from the account. */
  forget: string[];
}

export function planSync(
  names: string[],
  marks: SyncMark[],
  remotes: RemoteExport[],
): SyncPlan {
  const plan: SyncPlan = {
    download: [],
    upload: [],
    compare: [],
    removeHere: [],
    removeThere: [],
    forget: [],
  };
  const markOf = new Map(marks.map((mark) => [mark.name, mark]));
  const remoteOf = new Map(remotes.map((remote) => [remote.name, remote]));
  const here = new Set(names);

  for (const name of names) {
    const mark = markOf.get(name);
    const remote = remoteOf.get(name);
    if (!mark || mark.id === null) {
      if (remote) plan.compare.push(remote);
      else plan.upload.push(name);
    } else if (mark.edit !== null) plan.upload.push(name);
    else if (!remote) plan.removeHere.push(name);
    else if (remote.id !== mark.id) plan.download.push(remote);
  }
  for (const remote of remotes) {
    if (here.has(remote.name)) continue;
    const mark = markOf.get(remote.name);
    if (mark?.removed && mark.id === remote.id) plan.removeThere.push(remote);
    else plan.download.push(remote);
  }
  for (const { name, removed } of marks) {
    if (removed && !remoteOf.has(name)) plan.forget.push(name);
  }
  return plan;
}

/**
 * Makes this browser's exports and the account's match, and returns whether
 * this browser's changed. If it's interrupted, running it again carries on.
 */
export async function sync(account: Account): Promise<boolean> {
  const plan = planSync(
    await savedNames(),
    await syncMarks(),
    await account.list(),
  );
  for (const { id, name } of plan.removeThere) {
    await account.remove(id);
    await dropMark(name);
  }
  for (const name of plan.forget) await dropMark(name);
  for (const name of plan.removeHere) await forgetSynced(name);
  for (const remote of plan.download) {
    await keepDownloaded(await account.download(remote), remote.id);
  }
  for (const name of plan.upload) await upload(account, name);

  let renamed = false;
  for (const remote of plan.compare) {
    if (await settleName(account, remote)) renamed = true;
  }
  return renamed || plan.removeHere.length > 0 || plan.download.length > 0;
}

async function upload(account: Account, name: string): Promise<void> {
  // Read first, so a change made while it uploads is noticed afterwards
  const edit = await editOf(name);
  const saved = await savedExport(name);
  if (!saved) return; // removed since this started
  await settleUpload(name, edit, await account.upload(saved));
}

/**
 * Sorts out an export that has the same name here and in the account, and
 * returns whether it was renamed. Spotify names most exports the same, so if
 * they're different, this browser's gets a new name and both are kept.
 */
async function settleName(
  account: Account,
  remote: RemoteExport,
): Promise<boolean> {
  const edit = await editOf(remote.name);
  const mine = await savedExport(remote.name);
  if (!mine) return false;
  const theirs = await account.download(remote);
  const [their] = openSaved([theirs]).exports;
  if (!their) {
    await upload(account, mine.name);
    return false;
  }
  const others = (await savedExports()).filter((s) => s.name !== mine.name);
  const { saved } = addExports(
    [their, ...openSaved(others).exports],
    mine.files,
  );
  const [beside] = saved;
  if (!beside || beside.name === mine.name) {
    await settleUpload(mine.name, edit, remote.id);
    return false;
  }
  await renameExport(mine.name, beside);
  await keepDownloaded(theirs, remote.id);
  await upload(account, beside.name);
  return true;
}
