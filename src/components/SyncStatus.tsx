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
          Couldn't sync your exports, so your devices may not match.
          <button type="button" className="button small" onClick={onRetry}>
            Try again
          </button>
        </>
      )}
    </div>
  );
}
