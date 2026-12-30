import type { CSSProperties } from "react";
import "../styles/stat-tiles.css";

export interface Stat {
  label: string;
  value: string;
  /** Under the value, quieter, like "of 366". */
  note?: string;
}

/** A row of headline numbers. */
export function StatTiles({ stats }: { stats: Stat[] }) {
  return (
    <dl
      className="stat-tiles"
      style={{ "--tiles": stats.length } as CSSProperties}
    >
      {stats.map(({ label, value, note }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className="stat-value">{value}</dd>
          {note && <dd className="stat-note">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
