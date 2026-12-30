import type { History } from "../lib/history.ts";
import { HOME } from "../lib/route.ts";
import "../styles/top-bar.css";
import { Search } from "./Search.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

/** `history` is what can be searched, or null before there's any. */
export function TopBar({ history }: { history: History | null }) {
  return (
    <header className="top-bar">
      <a className="brand" href={HOME}>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        Statify
      </a>
      {history && <Search history={history} />}
      <ThemeToggle />
    </header>
  );
}
