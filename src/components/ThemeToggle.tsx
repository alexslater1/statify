import { useEffect, useState, type ReactNode } from "react";
import { applyTheme, savedTheme, type ThemeChoice } from "../lib/theme.ts";
import { Toggle } from "./Toggle.tsx";

const CHOICES: { value: ThemeChoice; label: string; icon: ReactNode }[] = [
  {
    value: "system",
    label: "Match system",
    icon: (
      <Icon>
        <rect x="1.5" y="2.5" width="13" height="9" rx="1.5" />
        <path d="M5.5 14.5h5M8 11.5v3" />
      </Icon>
    ),
  },
  {
    value: "light",
    label: "Light",
    icon: (
      <Icon>
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1" />
      </Icon>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: (
      <Icon>
        <path d="M13.5 9.5a5.5 5.5 0 0 1-7-7 5.5 5.5 0 1 0 7 7Z" />
      </Icon>
    ),
  },
];

/** Switches between light, dark and the system setting. */
export function ThemeToggle() {
  const [theme, setTheme] = useState(savedTheme);
  useEffect(() => applyTheme(theme), [theme]);

  return (
    <Toggle
      label="Theme"
      options={CHOICES}
      value={theme}
      onChange={(next) => setTheme(next)}
    />
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      {children}
    </svg>
  );
}
