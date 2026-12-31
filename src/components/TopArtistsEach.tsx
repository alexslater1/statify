import {
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { moveInList, scrollSub } from "../charts/layout.ts";
import { TABLET, useMedia } from "../charts/useMedia.ts";
import { useRowWindow } from "../charts/useRowWindow.ts";
import {
  countOf,
  formatDays,
  formatDuration,
  formatMonth,
  formatPercent,
} from "../lib/format.ts";
import type { History, Stream } from "../lib/history.ts";
import { artistHref } from "../lib/route.ts";
import type { Period } from "../lib/stats/period.ts";
import { noData, topArtistsEach, type TopBucket } from "../lib/stats/series.ts";
import "../styles/toggle.css";
import "../styles/top-artists-each.css";
import { Card } from "./Card.tsx";
import { useTooltip } from "./tooltip.ts";
import { topEachList, type Each } from "./topEach.ts";

const LIMIT = 5;
const CHOICES: { each: Each; label: string }[] = [
  { each: "month", label: "Months" },
  { each: "week", label: "Weeks" },
];

interface TopArtistsEachProps {
  history: History;
  streams: Stream[]; // the period's
  period: Period;
  dates: Period | null;
  each: Each;
  onEach(each: Each): void;
}

/** The artists listened to most in every month or week, newest first. */
export function TopArtistsEach({
  each,
  onEach,
  ...listening
}: TopArtistsEachProps) {
  const { history, streams, period } = listening;
  const buckets = useMemo(
    () =>
      topArtistsEach(
        streams,
        period,
        each,
        history.missingDays,
        LIMIT,
      ).reverse(),
    [streams, period, each, history],
  );
  // Narrower, the artists go under the month or week rather than beside it
  const stacked = useMedia(TABLET);
  const shown = stacked ? 3 : 8;
  return (
    <Card
      title={`Top artists each ${each}`}
      sub={scrollSub(
        `The ${LIMIT} you listened to most, newest ${each} first.`,
        buckets.length > shown,
      )}
      action={
        <div className="toggle" role="group" aria-label="Top artists each">
          {CHOICES.map((choice) => (
            <button
              key={choice.each}
              type="button"
              aria-pressed={each === choice.each}
              onClick={() => onEach(choice.each)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      }
    >
      <Rows
        key={`${each} ${stacked}`}
        {...listening}
        each={each}
        buckets={buckets}
        shown={shown}
        rowHeight={stacked ? 156 : 54}
      />
    </Card>
  );
}

function Rows({
  history: { artists, missingDays },
  period,
  dates,
  each,
  buckets,
  shown,
  rowHeight,
}: Omit<TopArtistsEachProps, "onEach" | "streams"> & {
  buckets: TopBucket[];
  shown: number;
  rowHeight: number;
}) {
  const tip = useTooltip();
  const missing = useMemo(() => new Set(missingDays), [missingDays]);
  const [active, setActive] = useState({ row: 0, place: 0 });
  const count = buckets.length;
  const { first, start, end, box, space, reveal } = useRowWindow({
    id: topEachList(each),
    rows: count,
    rowHeight,
    shown,
    spare: 5,
  });
  // Like RankedBars, the Tab key only stops at one place: the artist last
  // used, or the top one in view. Arrow keys go from there
  const stop =
    active.row >= start && active.row < end ? active : { row: first, place: 0 };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const across = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const row = across ? stop.row : moveInList(stop.row, e.key, count, shown);
    if (row === null) return;
    e.preventDefault();
    // Some have fewer artists, or none
    const last = Math.max(0, buckets[row].topArtists.length - 1);
    const place = Math.max(0, Math.min(last, stop.place + (across ?? 0)));
    const li = reveal(row, () =>
      setActive({ row, place }),
    ).querySelector<HTMLElement>(`[data-row="${row}"]`);
    (li?.querySelectorAll("a")[place] ?? li)?.focus({ preventScroll: true });
  };

  return (
    <div
      {...box}
      className="top-each-scroll"
      style={{ maxHeight: shown * rowHeight }}
    >
      <ul
        className="top-each"
        aria-label={`Top artists each ${each}`}
        style={{ ...space, "--row-height": `${rowHeight}px` } as CSSProperties}
        onKeyDown={onKeyDown}
      >
        {buckets.slice(start, end).map((bucket, n) => {
          const row = start + n;
          const top = bucket.topArtists;
          const name =
            each === "month"
              ? formatMonth(bucket.key)
              : formatDays(bucket.first, bucket.last);
          return (
            <li
              key={bucket.key}
              data-row={row}
              aria-setsize={count}
              aria-posinset={row + 1}
              // An artist's link takes the focus if there is one
              tabIndex={top.length > 0 ? undefined : row === stop.row ? 0 : -1}
              onFocus={(e) => {
                if (e.target === e.currentTarget) setActive({ row, place: 0 });
              }}
            >
              <div className="top-each-when">
                <strong>{name}</strong>
                <span>
                  {top.length > 0
                    ? formatDuration(bucket.ms)
                    : noData(bucket, period, missing)
                      ? "No data"
                      : "No listening"}
                  {bucket.partial && top.length > 0 && " · partly covered"}
                </span>
              </div>
              <ol>
                {top.map(({ artist, ms, plays }, place) => (
                  <li
                    key={artist}
                    {...tip({
                      value: formatDuration(ms),
                      lines: [
                        artists[artist].name,
                        `#${place + 1}, ${name}`,
                        countOf(plays, "play"),
                        `${formatPercent(ms / bucket.ms)} of that ${each}'s listening`,
                      ],
                    })}
                  >
                    <span className="rank">{place + 1}</span>
                    <a
                      className="name-link"
                      href={artistHref(artists[artist], dates)}
                      tabIndex={
                        row === stop.row && place === stop.place ? 0 : -1
                      }
                      onFocus={() => setActive({ row, place })}
                    >
                      {artists[artist].name}
                    </a>
                    <span className="top-each-time">{formatDuration(ms)}</span>
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
