import type { SyncState } from "../data/useSync.ts";
import "../styles/button.css";
import "../styles/sync-status.css";

interface SyncStatusProps {
  state: SyncState;
  onRetry(): void;
}

/** That exports are being synced, or that they couldn't be. */
export function SyncStatus({ state, onRetry }: SyncStatusProps) {
  return (
    <div className="sync-status" role="status">
      {state === "syncing" ? (
        <span className="opening">Syncing your exports…</span>
      ) : (
        <>
          {state === "full"
            ? "Your account is full, so some exports are only in this browser. Remove one you don't need to make room."
            : "Couldn't sync your exports, so your devices may not match."}
          <button type="button" className="button small" onClick={onRetry}>
            Try again
          </button>
        </>
      )}
    </div>
  );
}
