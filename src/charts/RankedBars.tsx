import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { MaybeLink } from "../components/MaybeLink.tsx";
import { useTooltip, type TooltipContent } from "../components/tooltip.ts";
import { formatNumber } from "../lib/format.ts";
import "../styles/ranked-bars.css";
import { moveInList } from "./layout.ts";
import { PHONE, useMedia } from "./useMedia.ts";
import { useRowWindow } from "./useRowWindow.ts";

/** How many rows show at once. */
export const BARS_SHOWN = 10;

export interface Ranked {
  key: string | number;
  name: string;
  /** The page the name links to. */
  href?: string;
  /** After the name, quieter, like a song's artist. */
  by?: string;
  byHref?: string;
  value: number;
  /** Shown at the end of the bar, like "120 h". */
  valueText: string;
  tip: TooltipContent;
}

interface RankedBarsProps<T> {
  /** What to list, highest value first. */
  items: T[];
  /** An item's row. Only called for rows about to be seen. */
  row(item: T): Ranked;
  /** See useRowWindow. */
  id: string;
  label: string;
}

/**
 * A numbered list with a bar for each item, longest first. It's a list
 * rather than a drawing so long names can be cut short with an ellipsis.
 *
 * It scrolls after the first ten rows (see useRowWindow).
 */
export function RankedBars<T>(props: RankedBarsProps<T>) {
  // On a phone the bar goes under the name
  const rowHeight = useMedia(PHONE) ? 49 : 29;
  return <Rows key={rowHeight} {...props} rowHeight={rowHeight} />;
}

function Rows<T>({
  items,
  row,
  id,
  label,
  rowHeight,
}: RankedBarsProps<T> & { rowHeight: number }) {
  const tip = useTooltip();
  const [active, setActive] = useState(0);
  const count = items.length;
  const { first, start, end, box, space, reveal } = useRowWindow({
    id,
    rows: count,
    rowHeight,
    shown: BARS_SHOWN,
    spare: 10,
  });
  // The whole list is one stop for the Tab key: the row last used, or the top
  // one in view. Arrow keys go from there
  const stop = active >= start && active < end ? active : first;
  const max = count > 0 ? row(items[0]).value : 0;

  const onKeyDown = (e: KeyboardEvent) => {
    const next = moveInList(stop, e.key, count, BARS_SHOWN);
    if (next === null || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    const li = reveal(next, () => setActive(next)).querySelector<HTMLElement>(
      `[data-row="${next}"]`,
    );
    (li?.querySelector("a") ?? li)?.focus({ preventScroll: true });
  };

  return (
    <div
      {...box}
      className="ranked-scroll"
      style={
        {
          maxHeight: BARS_SHOWN * rowHeight,
          "--row-height": `${rowHeight}px`,
          "--rank-length": formatNumber(count).length,
        } as CSSProperties
      }
    >
      <ol
        className="ranked-bars"
        aria-label={label}
        style={space}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const li = e.target.closest<HTMLElement>("[data-row]");
          if (li) setActive(Number(li.dataset.row));
        }}
      >
        {items.slice(start, end).map((item, n) => {
          const i = start + n;
          const r = row(item);
          const tabIndex = i === stop ? 0 : -1;
          return (
            // A link in the row takes the focus, and shows the row's tooltip
            <li
              key={r.key}
              data-row={i}
              aria-setsize={count}
              aria-posinset={i + 1}
              tabIndex={r.href || r.byHref ? undefined : tabIndex}
              {...tip(r.tip)}
            >
              <span className="rank">{formatNumber(i + 1)}</span>
              <span className="ranked-name">
                <MaybeLink href={r.href} tabIndex={tabIndex}>
                  {r.name}
                </MaybeLink>
                {r.by && (
                  <span className="by">
                    {" · "}
                    <MaybeLink href={r.byHref} tabIndex={tabIndex}>
                      {r.by}
                    </MaybeLink>
                  </span>
                )}
              </span>
              <span className="track">
                <span
                  className="fill"
                  // The bar shares its row with the value, which needs about 8ch
                  style={{
                    width: `calc((100% - 8ch) * ${max > 0 ? r.value / max : 0})`,
                  }}
                />
                <span className="value">{r.valueText}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
