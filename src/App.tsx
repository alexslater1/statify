import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useExports } from "./components/exports.ts";
import { FileDrop } from "./components/FileDrop.tsx";
import { useTooltipControl } from "./components/tooltip.ts";
import { TooltipProvider } from "./components/TooltipProvider.tsx";
import { TopBar } from "./components/TopBar.tsx";
import { useHash } from "./components/useHash.ts";
import { buildLibrary } from "./lib/library.ts";
import { HOME, parseRoute } from "./lib/route.ts";
import { ArtistPage } from "./pages/ArtistPage.tsx";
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
  const { exports, reading, notice, add, remove, removeFile } = useExports();
  const library = useMemo(
    () => (exports?.length ? buildLibrary(exports) : null),
    [exports],
  );
  const hash = useHash();
  const route = parseRoute(hash);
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

  let title = "Statify";
  if (route.page === "artist" && artist) title = `${artist.name} · Statify`;
  if (song && artist) title = `${song.title} by ${artist.name} · Statify`;
  useEffect(() => {
    document.title = title;
  }, [title]);

  // What was clicked is gone on the new page, so its tooltip goes too, and
  // the keyboard and screen readers start from the top
  const main = useRef<HTMLElement>(null);
  const shown = useRef(hash);
  const { hide } = useTooltipControl();
  useLayoutEffect(() => {
    if (shown.current === hash) return;
    shown.current = hash;
    hide();
    main.current?.focus({ preventScroll: true });
  }, [hash, hide]);

  return (
    <>
      <TopBar history={library?.history ?? null} />
      <FileDrop
        onDrop={(picked) => {
          // The overview says how adding them goes
          if (route.page !== "overview") window.location.hash = HOME;
          add(picked);
        }}
      />
      <main ref={main} tabIndex={-1}>
        {exports === null ? (
          <p className="lede opening">Opening your data…</p>
        ) : library === null ? (
          <Welcome onAdd={add} reading={reading} notice={notice} />
        ) : route.page === "artist" ? (
          <ArtistPage key={hash} library={library} artist={artist} />
        ) : route.page === "song" ? (
          <SongPage library={library} song={song} />
        ) : (
          <Overview
            exports={exports}
            library={library}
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
