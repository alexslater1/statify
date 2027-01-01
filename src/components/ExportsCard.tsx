import type { Exports } from "./exports.ts";
import { AddFiles } from "./AddFiles.tsx";
import { Card } from "./Card.tsx";
import { PrivacySettingsLink } from "./PrivacySettingsLink.tsx";
import { overlapNote } from "../lib/coverage.ts";
import { toLocal } from "../lib/dates.ts";
import { countOf, formatDay, formatEndTimes } from "../lib/format.ts";
import type { Export } from "../lib/spotify/exports.ts";
import { compareHistoryFiles, historyFile } from "../lib/spotify/files.ts";
import type { Overlap } from "../lib/spotify/merge.ts";
import "../styles/button.css";
import "../styles/exports-card.css";

type ExportsCardProps = Pick<Exports, "reading" | "notice" | "synced"> & {
  /** Oldest first. */
  exports: Export[];
  overlaps: Overlap[];
  onAdd: Exports["add"];
  onRemove: Exports["remove"];
  onRemoveFile: Exports["removeFile"];
};

/** The exports added so far, their files, and a way to add more. */
export function ExportsCard({
  exports,
  overlaps,
  onAdd,
  onRemove,
  onRemoveFile,
  reading,
  notice,
  synced,
}: ExportsCardProps) {
  return (
    <Card
      title="Exports"
      sub={`Where two overlap, the extended history is used, or else the newer one.${synced ? " Anything you add or remove here changes on your other devices too." : ""}`}
    >
      <ul className="export-list">
        {exports.map((ex) => (
          <li key={ex.name}>
            <div className="export-info">
              <strong>{formatEndTimes(ex.from, ex.to)}</strong>
              <span>
                {countOf(ex.records.length, "stream")} · {ex.name}
              </span>
            </div>
            <button
              type="button"
              className="button small"
              aria-label={`Remove ${ex.name}`}
              onClick={() => onRemove(ex.name)}
            >
              Remove
            </button>
            <ExportFiles
              ex={ex}
              onRemove={(file) => onRemoveFile(ex.name, file)}
            />
          </li>
        ))}
      </ul>
      {overlaps.length > 0 && (
        <ul className="overlap-list">
          {overlaps.map((o) => (
            <li key={`${o.unused} ${o.used}`}>{overlapNote(o)}</li>
          ))}
        </ul>
      )}
      <div className="add-more">
        <h3>Add another export</h3>
        <p>
          Drop it anywhere on this page, or choose it below.{" "}
          <WhatToAdd exports={exports} />
        </p>
        <AddFiles onAdd={onAdd} reading={reading} notice={notice} />
      </div>
    </Card>
  );
}

/**
 * Which kind of export would add the most: the extended history if there's
 * none, or else account data for what's been played since it ends, unless
 * there's some already.
 */
function WhatToAdd({ exports }: { exports: Export[] }) {
  const extended = exports.filter((ex) => ex.extended);
  if (extended.length === 0) {
    return (
      <>
        Account data only goes back about a year. For everything since you
        joined Spotify, request your <strong>Extended streaming history</strong>{" "}
        on Spotify's <PrivacySettingsLink /> page. It can take up to 30 days to
        arrive.
      </>
    );
  }
  const end = extended.reduce((a, b) => (b.to > a.to ? b : a)).to;
  if (exports.some((ex) => ex.to > end)) return null;
  return (
    <>
      Your extended history ends on {formatDay(toLocal(end).day)}. For what
      you've played since, request your <strong>Account data</strong> on
      Spotify's <PrivacySettingsLink /> page. It takes up to 5 days.
    </>
  );
}

/**
 * An export's files, open to start with if any are missing. Removing the last
 * one removes the export.
 */
function ExportFiles({
  ex,
  onRemove,
}: {
  ex: Export;
  onRemove(file: string): void;
}) {
  const files = [
    ...ex.files.map(({ name, from, to, streams }) => ({
      name,
      detail: `${formatEndTimes(from, to)} · ${countOf(streams, "stream")}`,
    })),
    ...ex.missingFiles.map((name) => ({ name, detail: null })),
  ].sort((a, b) =>
    compareHistoryFiles(historyFile(a.name)!, historyFile(b.name)!),
  );
  const missing = ex.missingFiles.length;
  return (
    <details className="export-files" open={missing > 0}>
      <summary>
        {countOf(ex.files.length, "file")}
        {missing > 0 && `, ${missing} missing`}
      </summary>
      <ul>
        {files.map(({ name, detail }) => (
          <li key={name}>
            <span>{name}</span>
            {detail ?? <span className="missing">Missing</span>}
            {detail !== null && (
              <button
                type="button"
                className="file-remove"
                aria-label={`Remove ${name} from ${ex.name}`}
                onClick={() => onRemove(name)}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
