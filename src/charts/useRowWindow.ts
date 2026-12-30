import { useLayoutEffect, useRef, useState, type UIEvent } from "react";
import { flushSync } from "react-dom";
import { savedListScroll } from "../components/scroll.ts";
import { useTooltipControl } from "../components/tooltip.ts";
import { rowsToDraw } from "./layout.ts";

interface RowWindow {
  /** Tells the page's lists apart, to go back to where each was scrolled. */
  id: string;
  rows: number;
  rowHeight: number;
  /** How many rows show at once. */
  shown: number;
  /** How many to draw either side, so scrolling doesn't outrun them. */
  spare: number;
}

/**
 * For a box that scrolls through many rows of one height, but only draws the
 * ones in view and a few either side, so it's as quick with thousands as with
 * ten. Give the box `box`, and what's in it `space`.
 */
export function useRowWindow({ id, rows, rowHeight, shown, spare }: RowWindow) {
  const { hide } = useTooltipControl();
  const ref = useRef<HTMLDivElement>(null);
  const rowAt = (scrollTop: number) => Math.floor(scrollTop / rowHeight);
  const [top, setTop] = useState(() => rowAt(savedListScroll(id)));
  useLayoutEffect(() => {
    ref.current!.scrollTop = savedListScroll(id);
  }, [id]);
  const { first, start, end } = rowsToDraw(top, rows, shown, spare);

  return {
    /** The first row in view. */
    first,
    /** The rows to draw, up to but not including `end`. */
    start,
    end,
    box: {
      ref,
      "data-list": id,
      onScroll: (e: UIEvent<HTMLElement>) => {
        setTop(rowAt(e.currentTarget.scrollTop));
        // What's under the pointer has changed. The keyboard's place hasn't
        if (!e.currentTarget.contains(document.activeElement)) hide();
      },
    },
    /** Room for the rows that aren't drawn. */
    space: {
      paddingTop: start * rowHeight,
      paddingBottom: (rows - end) * rowHeight,
    },
    /**
     * Scrolls just far enough to show all of a row, and draws it straight
     * away along with `update`. Gives back the box, to find the row in.
     */
    reveal(row: number, update: () => void): HTMLElement {
      const box = ref.current!;
      const y = row * rowHeight;
      const lowest = y + rowHeight - box.clientHeight;
      box.scrollTop = Math.min(y, Math.max(box.scrollTop, lowest));
      flushSync(() => {
        setTop(rowAt(box.scrollTop));
        update();
      });
      return box;
    },
  };
}
