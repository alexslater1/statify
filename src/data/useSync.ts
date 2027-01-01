import { useEffect, useState } from "react";
import { sync, type Account } from "../lib/sync.ts";

export type SyncState = "syncing" | "failed";

/**
 * Keeps this browser's exports the same as the account's while `on`: to start
 * with, and after each of the `changes` made here. Calls `onChanged` when
 * syncing has changed what's in this browser. `state` is null when there's
 * nothing to say.
 */
export function useSync(
  account: Account,
  on: boolean,
  changes: number,
  onChanged: () => Promise<void>,
): { state: SyncState | null; retry(): void } {
  const [attempt, setAttempt] = useState(0);
  const run = `${changes} ${attempt}`;
  const [ended, setEnded] = useState<{ run: string; failed: boolean }>();

  useEffect(() => {
    if (!on) return;
    let wanted = true;
    // One at a time, even with Statify open in two tabs
    navigator.locks
      .request("statify-sync", async () => {
        // A later run does the same work
        if (wanted && (await sync(account))) await onChanged();
      })
      .then(
        () => wanted && setEnded({ run, failed: false }),
        (error) => {
          console.error(error);
          if (wanted) setEnded({ run, failed: true });
        },
      );
    return () => {
      wanted = false;
    };
  }, [account, on, run, onChanged]);

  const retry = () => setAttempt((n) => n + 1);
  if (!on) return { state: null, retry };
  if (ended?.run !== run) return { state: "syncing", retry };
  return { state: ended.failed ? "failed" : null, retry };
}
