import type { ReactNode } from "react";
import "../styles/page-head.css";

interface PageHeadProps {
  title: string;
  /** Under the title. */
  children?: ReactNode;
  dateFilter?: ReactNode;
}

/** A page's title, with the dates it covers beside it. */
export function PageHead({ title, children, dateFilter }: PageHeadProps) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {children && <p className="lede">{children}</p>}
      </div>
      {dateFilter}
    </header>
  );
}
