import type { ReactNode } from "react";
import "../styles/card.css";

interface CardProps {
  title: string;
  sub?: string;
  /** Beside the title, like a choice of what to show. */
  action?: ReactNode;
  children: ReactNode;
}

/** A titled panel holding one chart or list. */
export function Card({ title, sub, action, children }: CardProps) {
  return (
    <section className="card">
      <header className="card-head">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
