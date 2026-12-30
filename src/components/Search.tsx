import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { countOf, formatHours } from "../lib/format.ts";
import type { History } from "../lib/history.ts";
import { artistHref, songHref } from "../lib/route.ts";
import { buildSearchIndex, search } from "../lib/search.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/search.css";

const LIMITS = { artists: 5, songs: 8 };

interface Result {
  href: string;
  name: string;
  by?: string;
  /** How much it's been played. */
  note: string;
}

/** The box that finds any artist or song and goes to its page. */
export function Search({
  history,
  dates,
}: {
  history: History;
  dates: Period | null;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Only got ready once it's wanted, so it doesn't slow the page opening
  const [wanted, setWanted] = useState(false);
  const index = useMemo(
    () => (wanted ? buildSearchIndex(history) : null),
    [wanted, history],
  );
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();

  const groups = useMemo(() => {
    const found = index && search(index, query, LIMITS);
    const artists: Result[] = (found?.artists ?? []).map(({ artist, ms }) => ({
      href: artistHref(artist, dates),
      name: artist.name,
      note: formatHours(ms),
    }));
    const songs: Result[] = (found?.songs ?? []).map(
      ({ song, artist, plays }) => ({
        href: songHref(song, artist, dates),
        name: song.title,
        by: artist.name,
        note: countOf(plays, "play"),
      }),
    );
    return [
      { title: "Artists", from: 0, results: artists },
      { title: "Songs", from: artists.length, results: songs },
    ].filter((g) => g.results.length > 0);
  }, [index, query, dates]);
  const count = groups.reduce((sum, g) => sum + g.results.length, 0);
  const shown = open && query.trim() !== "";
  const optionId = (i: number) => `${id}-${i}`;

  const close = () => {
    setOpen(false);
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (shown) close();
      else setQuery("");
    } else if (e.nativeEvent.isComposing) {
      return; // Enter and arrows are picking characters, as in Japanese
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!shown) setOpen(true);
      else if (count > 0) {
        const next = (active + (e.key === "ArrowDown" ? 1 : -1)) % count;
        const i = (next + count) % count;
        setActive(i);
        document.getElementById(optionId(i))?.scrollIntoView({
          block: "nearest",
        });
      }
    } else if (e.key === "Enter" && shown) {
      e.preventDefault();
      // A click, so it's just like picking it with the mouse
      document.getElementById(optionId(active))?.click();
    }
  };

  return (
    <div
      className="search"
      role="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg>
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="Search artists and songs"
        aria-expanded={shown}
        aria-controls={`${id}-results`}
        aria-autocomplete="list"
        aria-activedescendant={
          shown && count > 0 ? optionId(active) : undefined
        }
        placeholder="Search artists and songs"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onFocus={() => {
          setWanted(true);
          setOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          popup.current?.scrollTo(0, 0);
        }}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <div
          ref={popup}
          className="search-results"
          // Keeps the box focused, so it doesn't close before the click
          onMouseDown={(e) => e.preventDefault()}
        >
          <div id={`${id}-results`} role="listbox" aria-label="Results">
            {groups.map(({ title, from, results }) => (
              <div key={title} role="group" aria-label={title}>
                <div className="search-group" aria-hidden="true">
                  {title}
                  {dates && ", by all-time listening"}
                </div>
                {results.map((r, n) => (
                  <a
                    key={r.href}
                    id={optionId(from + n)}
                    role="option"
                    aria-selected={from + n === active}
                    tabIndex={-1}
                    href={r.href}
                    onPointerMove={() => setActive(from + n)}
                    onClick={(e) => {
                      // Opening it in a new tab leaves the search as it is
                      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                      close();
                      setQuery("");
                      input.current?.blur();
                    }}
                  >
                    <span className="search-name">
                      {r.name}
                      {r.by && <span className="by"> · {r.by}</span>}
                    </span>
                    <span className="search-note">{r.note}</span>
                  </a>
                ))}
              </div>
            ))}
          </div>
          {count === 0 && (
            <p role="status">No artists or songs match “{query.trim()}”.</p>
          )}
        </div>
      )}
    </div>
  );
}
