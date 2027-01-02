import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { DateFilter } from "./components/DateFilter.tsx";
import { useExports } from "./components/exports.ts";
import { FileDrop } from "./components/FileDrop.tsx";
import { SyncStatus } from "./components/SyncStatus.tsx";
import { useTooltipControl } from "./components/tooltip.ts";
import { TooltipProvider } from "./components/TooltipProvider.tsx";
import { TopBar } from "./components/TopBar.tsx";
import { useHash } from "./components/useHash.ts";
import { account } from "./data/exports.ts";
import { useRealAlbums } from "./data/useRealAlbums.ts";
import { useSync } from "./data/useSync.ts";
import { useName, useUser } from "./data/useUser.ts";
import { buildLibrary } from "./lib/library.ts";
import { datesQuery, homeHref, pagePath, parseRoute } from "./lib/route.ts";
import { periodIn } from "./lib/stats/dates.ts";
import { AlbumPage } from "./pages/AlbumPage.tsx";
import { ArtistPage } from "./pages/ArtistPage.tsx";
import { Login } from "./pages/Login.tsx";
import { Overview } from "./pages/Overview.tsx";
import { SongPage } from "./pages/SongPage.tsx";
import { Welcome } from "./pages/Welcome.tsx";

export default function App() {
  return (
    <TooltipProvider>
      <Site />
    </TooltipProvider>
  );
}

function Site() {
  const userId = useUser();
  if (userId) return <Stats userId={userId} />;
  return (
    <>
      <TopBar history={null} dates={null} />
      <main>{userId === null && <Login />}</main>
    </>
  );
}

function Stats({ userId }: { userId: string }) {
  const name = useName(userId);
  const { exports, reading, notice, add, remove, removeFile, changes, reopen } =
    useExports(userId);
  const { state: syncState, retry } = useSync(
    account,
    exports !== null,
    changes,
    reopen,
  );
  const realAlbums = useRealAlbums();
  const opening = exports === null || realAlbums === undefined;
  const library = useMemo(
    () =>
      exports?.length && realAlbums !== undefined
        ? buildLibrary(exports, realAlbums ?? undefined)
        : null,
    [exports, realAlbums],
  );
  const hash = useHash();
  const path = pagePath(hash);
  const route = useMemo(() => parseRoute(hash), [hash]);
  const { dates } = route;
  const period = useMemo(
    () => (library?.period ? periodIn(library.period, dates) : null),
    [library, dates],
  );
  const artist =
    route.page === "overview"
      ? undefined
      : library?.history.artists.find((a) => a.key === route.artist);
  const song =
    route.page === "song" && artist
      ? library?.history.songs.find(
          (s) => s.artist === artist.id && s.key === route.song,
        )
      : undefined;
  const album =
    route.page === "album" && artist
      ? library?.history.albums.find(
          (a) => a.artist === artist.id && a.key === route.album,
        )
      : undefined;

  let title = "Statify";
  if (route.page === "artist" && artist) title = `${artist.name} · Statify`;
  if (song && artist) title = `${song.title} by ${artist.name} · Statify`;
  if (album && artist) title = `${album.title} by ${artist.name} · Statify`;
  useEffect(() => {
    document.title = title;
  }, [title]);

  // What was clicked is gone on the new page, so its tooltip goes too, and
  // the keyboard and screen readers start from the top
  const main = useRef<HTMLElement>(null);
  const shown = useRef(path);
  const { hide } = useTooltipControl();
  useLayoutEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    hide();
    main.current?.focus({ preventScroll: true });
  }, [path, hide]);

  const view = library && {
    library,
    dates,
    period,
    dateFilter: library.period && (
      <DateFilter
        whole={library.period}
        dates={dates}
        onChange={(next) =>
          // In place of these dates, so Back goes to the page before
          window.location.replace(path + datesQuery(next))
        }
      />
    ),
  };

  return (
    <>
      <TopBar
        history={library?.history ?? null}
        dates={dates}
        name={name}
        loggedIn
      />
      <FileDrop
        onDrop={(picked) => {
          // The overview says how adding them goes
          if (route.page !== "overview") window.location.hash = homeHref(dates);
          add(picked);
        }}
      />
      <main ref={main} tabIndex={-1}>
        {syncState && <SyncStatus state={syncState} onRetry={retry} />}
        {opening ? (
          <p className="lede opening">Opening your data…</p>
        ) : view === null ? (
          <Welcome onAdd={add} reading={reading} notice={notice} />
        ) : route.page === "artist" ? (
          <ArtistPage key={path} {...view} artist={artist} />
        ) : route.page === "song" ? (
          <SongPage key={path} {...view} song={song} />
        ) : route.page === "album" ? (
          <AlbumPage key={path} {...view} album={album} />
        ) : (
          <Overview
            {...view}
            exports={exports}
            onAdd={add}
            onRemove={remove}
            onRemoveFile={removeFile}
            reading={reading}
            notice={notice}
          />
        )}
      </main>
    </>
  );
}
