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
import { albumHref, artistHref, songHref } from "../lib/route.ts";
import type { AlbumListen } from "../lib/stats/albums.ts";
import type { Period } from "../lib/stats/period.ts";
import { noData, topEach, type TopBucket } from "../lib/stats/series.ts";
import "../styles/top-each.css";
import { Card } from "./Card.tsx";
import { Toggle } from "./Toggle.tsx";
import { useTooltip, type TooltipContent } from "./tooltip.ts";
import { topList, type Each, type What } from "./topChoice.ts";

const LIMIT = 5;

/** What puts something in the top five. */
const MOST: Record<What, string> = {
  artists: "listened to most",
  songs: "played most",
  albums: "listened to in full most often",
};

interface TopEachProps {
  history: History;
  streams: Stream[]; // the period's
  /** Every album listen, from findAlbumListens. */
  albumListens: AlbumListen[];
  period: Period;
  dates: Period | null;
  what: What;
  each: Each;
  onEach(each: Each): void;
}

/** The top artists, songs or albums of every month or week, newest first. */
export function TopEach({
  what,
  each,
  onEach,
  streams,
  albumListens,
  ...listening
}: TopEachProps) {
  const { history, period } = listening;
  const buckets = useMemo(
    () =>
      topEach(
        streams,
        albumListens,
        period,
        each,
        history.missingDays,
        LIMIT,
      ).reverse(),
    [streams, albumListens, period, each, history],
  );
  // Narrower, the top five go under the month or week rather than beside it
  const stacked = useMedia(TABLET);
  const shown = stacked ? 3 : 8;
  return (
    <Card
      title={`Top ${what} each ${each}`}
      sub={scrollSub(
        `The ${LIMIT} you ${MOST[what]}, newest ${each} first.`,
        buckets.length > shown,
      )}
      action={
        <Toggle
          label={`Top ${what} each`}
          options={[
            { value: "month", label: "Months" },
            { value: "week", label: "Weeks" },
          ]}
          value={each}
          onChange={(next) => onEach(next)}
        />
      }
    >
      <Rows
        key={`${each} ${stacked}`}
        {...listening}
        what={what}
        each={each}
        buckets={buckets}
        stacked={stacked}
        shown={shown}
        rowHeight={stacked ? 156 : 54}
      />
    </Card>
  );
}

/** One of a month or week's top five. */
interface Place {
  id: number;
  name: string;
  href: string;
  /** A song or album's artist. */
  by?: string;
  value: string;
  tip: TooltipContent;
}

function Rows({
  history: { artists, songs, albums, missingDays },
  period,
  dates,
  what,
  each,
  buckets,
  stacked,
  shown,
  rowHeight,
}: Omit<TopEachProps, "onEach" | "streams" | "albumListens"> & {
  buckets: TopBucket[];
  stacked: boolean;
  shown: number;
  rowHeight: number;
}) {
  const tip = useTooltip();
  const missing = useMemo(() => new Set(missingDays), [missingDays]);
  const [active, setActive] = useState({ row: 0, place: 0 });
  const count = buckets.length;
  const { first, start, end, box, space, reveal } = useRowWindow({
    id: topList(what, each),
    rows: count,
    rowHeight,
    shown,
    spare: 5,
  });
  // Like RankedBars, the Tab key only stops at one place: the name last used,
  // or the top one in view. Arrow keys go from there
  const stop =
    active.row >= start && active.row < end ? active : { row: first, place: 0 };

  const places = (bucket: TopBucket, when: string): Place[] => {
    if (what === "artists") {
      return bucket.topArtists.map(({ artist, ms, plays }, i) => ({
        id: artist,
        name: artists[artist].name,
        href: artistHref(artists[artist], dates),
        value: formatDuration(ms),
        tip: {
          value: formatDuration(ms),
          lines: [
            artists[artist].name,
            `#${i + 1}, ${when}`,
            countOf(plays, "play"),
            `${formatPercent(ms / bucket.ms)} of that ${each}'s listening`,
          ],
        },
      }));
    }
    if (what === "albums") {
      return bucket.topAlbums.map(({ album, listens, ms }, i) => {
        const { title, artist } = albums[album];
        return {
          id: album,
          name: title,
          href: albumHref(albums[album], artists[artist], dates),
          by: artists[artist].name,
          value: countOf(listens, "listen"),
          tip: {
            value: countOf(listens, "listen"),
            lines: [
              title,
              artists[artist].name,
              `#${i + 1}, ${when}`,
              `${formatDuration(ms)} in those listens`,
            ],
          },
        };
      });
    }
    return bucket.topSongs.map(({ song, ms, plays }, i) => {
      const { title, artist } = songs[song];
      return {
        id: song,
        name: title,
        href: songHref(songs[song], artists[artist], dates),
        by: artists[artist].name,
        value: countOf(plays, "play"),
        tip: {
          value: countOf(plays, "play"),
          lines: [
            title,
            artists[artist].name,
            `#${i + 1}, ${when}`,
            `${formatDuration(ms)} in all`,
          ],
        },
      };
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const across = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const row = across ? stop.row : moveInList(stop.row, e.key, count, shown);
    if (row === null) return;
    e.preventDefault();
    // Some have fewer than five, or none
    const { topArtists, topSongs, topAlbums } = buckets[row];
    const top = { artists: topArtists, songs: topSongs, albums: topAlbums };
    const last = top[what].length - 1;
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
        aria-label={`Top ${what} each ${each}`}
        style={{ ...space, "--row-height": `${rowHeight}px` } as CSSProperties}
        onKeyDown={onKeyDown}
      >
        {buckets.slice(start, end).map((bucket, n) => {
          const row = start + n;
          const when =
            each === "month"
              ? formatMonth(bucket.key)
              : formatDays(bucket.first, bucket.last);
          const top = places(bucket, when);
          const total = {
            artists: formatDuration(bucket.ms),
            songs: countOf(bucket.plays, "play"),
            albums: countOf(bucket.albumListens, "album listen"),
          }[what];
          return (
            <li
              key={bucket.key}
              data-row={row}
              aria-setsize={count}
              aria-posinset={row + 1}
              // A name's link takes the focus if there is one
              tabIndex={top.length > 0 ? undefined : row === stop.row ? 0 : -1}
              onFocus={(e) => {
                if (e.target === e.currentTarget) setActive({ row, place: 0 });
              }}
            >
              <div className="top-each-when">
                <strong>{when}</strong>
                <span>
                  {bucket.streams > 0
                    ? total
                    : noData(bucket, period, missing)
                      ? "No data"
                      : "No listening"}
                  {bucket.partial && bucket.streams > 0 && " · partly covered"}
                </span>
              </div>
              <ol>
                {top.map((p, place) => {
                  const by = p.by && <span className="by"> · {p.by}</span>;
                  return (
                    <li key={p.id} {...tip(p.tip)}>
                      <span className="rank">{place + 1}</span>
                      <span className="top-each-name">
                        <a
                          className="name-link"
                          href={p.href}
                          tabIndex={
                            row === stop.row && place === stop.place ? 0 : -1
                          }
                          onFocus={() => setActive({ row, place })}
                        >
                          {p.name}
                        </a>
                        {stacked && by}
                      </span>
                      <span className="top-each-value">
                        {p.value}
                        {!stacked && by}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
