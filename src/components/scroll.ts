// Where the page and the lists in it were scrolled to, kept with each entry in
// the browser's history so going back returns to the same place

interface Scrolled {
  page: number;
  lists: Record<string, number>; // by data-list
}

function saved(): Partial<Scrolled> {
  if (typeof window === "undefined") return {};
  const state = window.history.state as { scrolled?: Scrolled } | null;
  return state?.scrolled ?? {};
}

/** Call it before leaving a page. */
export function rememberScroll(): void {
  const lists: Record<string, number> = {};
  for (const list of document.querySelectorAll<HTMLElement>("[data-list]")) {
    lists[list.dataset.list!] = list.scrollTop;
  }
  const scrolled: Scrolled = { page: window.scrollY, lists };
  window.history.replaceState({ scrolled }, "");
}

export function savedPageScroll(): number {
  return saved().page ?? 0;
}

/** Whether the page had this list on it when it was left. */
export function wasShowing(list: string): boolean {
  return saved().lists?.[list] !== undefined;
}

export function savedListScroll(list: string): number {
  return saved().lists?.[list] ?? 0;
}
