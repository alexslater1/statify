import type { ReactNode } from "react";
import "../styles/toggle.css";

interface ToggleProps<V extends string> {
  /** What's being chosen, for screen readers. */
  label: string;
  options: {
    value: V;
    label: string;
    /** Shown in place of the label. */
    icon?: ReactNode;
  }[];
  value: V;
  onChange(value: V): void;
}

/** A few buttons side by side, one of them chosen. */
export function Toggle<V extends string>({
  label,
  options,
  value,
  onChange,
}: ToggleProps<V>) {
  return (
    <div className="toggle" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-label={option.icon ? option.label : undefined}
          title={option.icon ? option.label : undefined}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.icon ?? option.label}
        </button>
      ))}
    </div>
  );
}
