import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { daily, historyFile } from "../test/fixtures.ts";
import type { SavedExport } from "./saved.ts";
import {
  forgetExports,
  forgetFile,
  openStorage,
  saveExports,
  savedExports,
  savedNames,
} from "./storage.ts";
import { sync, type Account } from "./sync.ts";

/** An account that keeps exports in memory. */
class FakeAccount implements Account {
  exports = new Map<number, SavedExport>();
  uploads = 0;
  /** Called in the middle of each upload. */
  onUpload = async () => {};

  async list() {
    return [...this.exports].map(([id, { name }]) => ({ id, name }));
  }
  async download({ id }: { id: number }) {
    return structuredClone(this.exports.get(id)!);
  }
  async upload(saved: SavedExport) {
    await this.onUpload();
    for (const [id, { name }] of this.exports) {
      if (name === saved.name) this.exports.delete(id);
    }
    this.exports.set(++this.uploads, structuredClone(saved));
    return this.uploads;
  }
  async remove(id: number) {
    this.exports.delete(id);
  }
  names() {
    return [...this.exports.values()].map(({ name }) => name).sort();
  }
}

/** An export with a file for each of these months. */
function saved(name: string, ...months: string[]): SavedExport {
  return {
    name,
    files: months.map((month, n) =>
      historyFile(name, n, daily(`${month}-01`, `${month}-09`)),
    ),
  };
}

let account: FakeAccount;
let laptop: IDBFactory;
let phone: IDBFactory;

const switchTo = (device: IDBFactory) => (globalThis.indexedDB = device);

beforeEach(async () => {
  account = new FakeAccount();
  laptop = new IDBFactory();
  phone = new IDBFactory();
  switchTo(laptop);
  await openStorage("alex");
});

/** Puts exports where they were kept before Statify needed an account. */
function keepWithoutAccount(version: number, stores: Record<string, object[]>) {
  return new Promise<void>((resolve) => {
    const request = indexedDB.open("statify", version);
    request.onupgradeneeded = () => {
      for (const [name, rows] of Object.entries(stores)) {
        const store = request.result.createObjectStore(name, {
          keyPath: "name",
        });
        for (const row of rows) store.put(row);
      }
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
  });
}

/** Adds an export on the laptop and syncs it to the phone. */
async function onBoth(ex: SavedExport) {
  switchTo(laptop);
  await saveExports([ex]);
  await sync(account);
  switchTo(phone);
  await sync(account);
}

describe("sync", () => {
  it("puts an export added on one device on the others", async () => {
    const ex = saved("2026-09", "2026-08", "2026-09");
    await saveExports([ex]);
    expect(await sync(account)).toBe(false);
    switchTo(phone);
    expect(await sync(account)).toBe(true);
    expect(await savedExports()).toEqual([ex]);
  });

  it("does nothing once they match", async () => {
    await onBoth(saved("2026-09", "2026-09"));
    for (const device of [laptop, phone]) {
      switchTo(device);
      expect(await sync(account)).toBe(false);
    }
    expect(account.uploads).toBe(1);
  });

  it("removes an export from every device", async () => {
    await onBoth(saved("2026-09", "2026-09"));
    await forgetExports(["2026-09"], true);
    await sync(account);
    expect(account.names()).toEqual([]);
    switchTo(laptop);
    expect(await sync(account)).toBe(true);
    expect(await savedNames()).toEqual([]);
  });

  it("gets back an export removed while logged out", async () => {
    await onBoth(saved("2026-09", "2026-09"));
    await forgetExports(["2026-09"]);
    await sync(account);
    expect(await savedNames()).toEqual(["2026-09"]);
  });

  it("takes a file removed on one device off the others", async () => {
    await onBoth(saved("2026-09", "2026-08", "2026-09"));
    await forgetFile("2026-09", "StreamingHistory_music_0.json", true);
    await sync(account);
    switchTo(laptop);
    await sync(account);
    const [{ files }] = await savedExports();
    expect(files.map(({ path }) => path)).toEqual([
      "2026-09/StreamingHistory_music_1.json",
    ]);
  });

  it("keeps both of two exports with the same name", async () => {
    await saveExports([saved("Spotify Account Data", "2025-11")]);
    await sync(account);
    switchTo(phone);
    await saveExports([saved("Spotify Account Data", "2026-09")]);
    expect(await sync(account)).toBe(true);
    const both = ["Spotify Account Data", "Spotify Account Data (2)"];
    expect(await savedNames()).toEqual(both);
    expect(account.names()).toEqual(both);
    expect(await sync(account)).toBe(false);
    switchTo(laptop);
    await sync(account);
    const [first, second] = await savedExports();
    expect(first.files[0].text).toContain("2025-11-01");
    expect(second.files[0].text).toContain("2026-09-01");
  });

  it("knows the same export added on two devices", async () => {
    for (const device of [laptop, phone]) {
      switchTo(device);
      await saveExports([saved("2026-09", "2026-09")]);
      await sync(account);
    }
    expect(account.uploads).toBe(1);
    expect(await savedNames()).toEqual(["2026-09"]);
  });

  it("uploads a change made while it was uploading", async () => {
    await saveExports([saved("2026-09", "2026-08")]);
    account.onUpload = async () => {
      account.onUpload = async () => {};
      await saveExports([saved("2026-09", "2026-09")]);
    };
    await sync(account);
    await sync(account);
    const [{ files }] = account.exports.values();
    expect(files[0].text).toContain("2026-09-01");
  });

  it("removes an export that was removed while it was uploading", async () => {
    await saveExports([saved("2026-09", "2026-09")]);
    account.onUpload = () => forgetExports(["2026-09"], true);
    await sync(account);
    await sync(account);
    expect(account.names()).toEqual([]);
    expect(await savedNames()).toEqual([]);
  });

  it("carries on after an upload fails", async () => {
    await saveExports([saved("2026-09", "2026-09")]);
    account.onUpload = () => Promise.reject(new Error("offline"));
    await expect(sync(account)).rejects.toThrow("offline");
    expect(await savedNames()).toEqual(["2026-09"]);
    account.onUpload = async () => {};
    await sync(account);
    expect(account.names()).toEqual(["2026-09"]);
  });

  it("uploads what was kept before Statify could sync", async () => {
    const ex = saved("2026-09", "2026-09");
    switchTo(new IDBFactory());
    await keepWithoutAccount(1, { exports: [ex] });
    await openStorage("alex");
    await sync(account);
    await sync(account);
    expect(await savedExports()).toEqual([ex]);
    expect(account.uploads).toBe(1);
  });

  it("keeps two people's exports in one browser apart", async () => {
    const sams = new FakeAccount();
    await saveExports([saved("2026-09", "2026-09")]);
    await sync(account);
    await openStorage("sam");
    expect(await sync(sams)).toBe(false);
    expect(await savedNames()).toEqual([]);
    await openStorage("alex");
    expect(await sync(account)).toBe(false);
    expect(await savedNames()).toEqual(["2026-09"]);
  });
});

describe("openStorage", () => {
  beforeEach(() => switchTo(new IDBFactory()));

  it("gives exports from before accounts to the first to log in", async () => {
    await keepWithoutAccount(2, {
      exports: [saved("2026-09", "2026-09")],
      sync: [],
    });
    await openStorage("sam");
    await sync(account);
    expect(account.names()).toEqual(["2026-09"]);
    await openStorage("kim");
    expect(await savedNames()).toEqual([]);
    await openStorage("sam");
    expect(await savedNames()).toEqual(["2026-09"]);
  });

  it("leaves out ones that are already in an account, unless changed", async () => {
    const names = ["2025-11", "2026-09", "2026-10"];
    await keepWithoutAccount(2, {
      exports: names.map((name) => saved(name, name)),
      sync: [
        { name: "2025-11", id: 1, edit: null, removed: false },
        { name: "2026-09", id: 2, edit: "x", removed: false },
      ],
    });
    await openStorage("sam");
    expect(await savedNames()).toEqual(["2026-09", "2026-10"]);
  });
});
