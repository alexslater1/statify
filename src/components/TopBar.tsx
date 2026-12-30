import { HOME } from "../lib/route.ts";
import "../styles/top-bar.css";
import { ThemeToggle } from "./ThemeToggle.tsx";

export function TopBar() {
  return (
    <header className="top-bar">
      <a className="brand" href={HOME}>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        Statify
      </a>
      <ThemeToggle />
    </header>
  );
}
