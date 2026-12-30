import type { ReactNode } from "react";

/** A name that links to its page, if it has one. */
export function MaybeLink({
  href,
  children,
}: {
  href?: string;
  children: ReactNode;
}) {
  if (!href) return children;
  return (
    <a className="name-link" href={href}>
      {children}
    </a>
  );
}
