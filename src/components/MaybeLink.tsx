import type { ReactNode } from "react";

/** A name that links to its page, if it has one. */
export function MaybeLink({
  href,
  tabIndex,
  children,
}: {
  href?: string;
  tabIndex?: number;
  children: ReactNode;
}) {
  if (!href) return children;
  return (
    <a className="name-link" href={href} tabIndex={tabIndex}>
      {children}
    </a>
  );
}
