import { useMemo } from "react";
import { scrollSub } from "../charts/layout.ts";
import { BARS_SHOWN, RankedBars } from "../charts/RankedBars.tsx";
import {
  countOf,
  formatHours,
  formatList,
  formatNumber,
  formatPercent,
} from "../lib/format.ts";
import type { History } from "../lib/history.ts";
import { albumHref, artistHref } from "../lib/route.ts";
import { lacksShuffle } from "../lib/saved.ts";
import type { Export } from "../lib/spotify/exports.ts";
import {
  albumListening,
  topAlbums,
  type AlbumListen,
} from "../lib/stats/albums.ts";
import type { Period } from "../lib/stats/period.ts";
import type { Bucket } from "../lib/stats/series.ts";
import { Card } from "./Card.tsx";
import { MonthColumns } from "./MonthColumns.tsx";
import { StatTiles } from "./StatTiles.tsx";

interface AlbumListensProps {
  history: History;
  /** Every album listen, from findAlbumListens. */
  all: AlbumListen[];
  /** All the listening in each month of the period. */
  months: Bucket[];
  period: Period;
  dates: Period | null;
  exports: Export[];
}

/** How much the user listens to whole albums, and which. */
export function AlbumListens({
  history,
  all,
  months,
  period,
  dates,
  exports,
}: AlbumListensProps) {
  const { albums, artists } = history;
  const { listens, share } = useMemo(
    () => albumListening(all, history, period),
    [all, history, period],
  );
  const top = useMemo(() => topAlbums(listens), [listens]);
  const byMonth = useMemo(() => {
    const byMonth = new Map<string, AlbumListen[]>();
    for (const listen of listens) {
      const month = listen.day.slice(0, 7);
      const inMonth = byMonth.get(month);
      if (inMonth) inMonth.push(listen);
      else byMonth.set(month, [listen]);
    }
    return byMonth;
  }, [listens]);

  if (!exports.some((ex) => ex.extended)) {
    return (
      <p className="lede">
        To see the albums you've listened to in full, add your Extended
        streaming history. Account data doesn't say which album a song was
        played from.
      </p>
    );
  }
  const outdated = exports.filter(lacksShuffle).map((ex) => ex.name);
  const addAgain = outdated.length > 0 && (
    <p className="lede">
      Add {formatList(outdated)} again to count the albums you've listened to in
      full. Statify didn't keep whether shuffle was on when you last added{" "}
      {outdated.length === 1 ? "it" : "them"}.
    </p>
  );
  if (listens.length === 0) {
    return (
      addAgain || (
        <p className="lede">
          You didn't listen to any albums in full in these dates.
        </p>
      )
    );
  }
  return (
    <>
      {addAgain}
      <StatTiles
        stats={[
          {
            label: "Album listens",
            value: formatNumber(listens.length),
            note: "at least 80% in one sitting",
          },
          { label: "Different albums", value: formatNumber(top.length) },
          {
            label: "Share",
            value: formatPercent(share),
            note: "of your listening",
          },
        ]}
      />
      <Card
        title="Album listens per month"
        sub={
          exports.every((ex) => ex.extended)
            ? undefined
            : "Only from your extended history, since account data doesn't name albums."
        }
      >
        <MonthColumns
          label="Albums listened to in full each month"
          months={months}
          period={period}
          missingDays={history.missingDays}
          format={formatNumber}
          whole
          value={(m) => byMonth.get(m.key)?.length ?? 0}
          tip={(m) => {
            const inMonth = byMonth.get(m.key) ?? [];
            return {
              value: countOf(inMonth.length, "album listen"),
              lines: topAlbums(inMonth)
                .slice(0, 3)
                .map(
                  (a, i) =>
                    `${i + 1}. ${albums[a.album].title} (${formatNumber(a.listens)})`,
                ),
            };
          }}
        />
      </Card>
      <Card
        title="Most listened to in full"
        sub={scrollSub(
          "By how many times you listened to all or most of them in one sitting.",
          top.length > BARS_SHOWN,
        )}
      >
        <RankedBars
          id="albums"
          label="Albums by times listened to in full"
          items={top}
          row={({ album, listens, ms }) => {
            const { title, artist } = albums[album];
            return {
              key: album,
              name: title,
              href: albumHref(albums[album], artists[artist], dates),
              by: artists[artist].name,
              byHref: artistHref(artists[artist], dates),
              value: listens,
              valueText: formatNumber(listens),
              tip: {
                value: countOf(listens, "listen"),
                lines: [
                  title,
                  artists[artist].name,
                  `${formatHours(ms)} in those listens`,
                ],
              },
            };
          }}
        />
      </Card>
    </>
  );
}
