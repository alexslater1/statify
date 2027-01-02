import { useMemo } from "react";
import {
  countOf,
  formatDays,
  formatList,
  formatNumber,
  formatPercent,
} from "../lib/format.ts";
import type { History } from "../lib/history.ts";
import { lacksShuffle } from "../lib/saved.ts";
import type { Export } from "../lib/spotify/exports.ts";
import {
  albumListening,
  topAlbums,
  type AlbumListen,
} from "../lib/stats/albums.ts";
import { inPeriod, type Period } from "../lib/stats/period.ts";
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
  exports: Export[];
}

/** How much the user listens to whole albums, and when. */
export function AlbumListens({
  history,
  all,
  months,
  period,
  exports,
}: AlbumListensProps) {
  const { albums } = history;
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

  const guessed = useMemo(
    () => history.streams.filter((s) => s.guessed && inPeriod(s.day, period)),
    [history, period],
  );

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
  const guesses =
    guessed.length > 0
      ? `Your listening from ${formatDays(guessed[0].day, guessed[guessed.length - 1].day)} is from account data, which doesn't name albums. They're worked out from the order you played songs in, so some could be wrong or missing.`
      : undefined;
  if (listens.length === 0) {
    return (
      addAgain || (
        <p className="lede">
          You didn't listen to any albums in full in these dates. {guesses}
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
      <Card title="Album listens per month" sub={guesses}>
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
    </>
  );
}
