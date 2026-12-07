import type { ReactNode } from "react";

/**
 * The head of a knowledge page, as mikro's detail pages draw theirs: where it sits, its
 * mark and name, a line of chips, one quiet line of who and when. The facts are the Info rail's.
 */
export const ObjectHeader = ({
  tile,
  title,
  chips,
  trail,
  meta,
  children,
}: {
  tile: ReactNode;
  title: ReactNode;
  chips?: ReactNode;
  /** What it sits in: the `part_of` chain, the protocol of an event. */
  trail?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
}) => (
  <header className="flex min-w-0 flex-col gap-1.5">
    {trail && <nav className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">{trail}</nav>}
    <div className="flex min-w-0 items-start gap-3">
      {tile}
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="break-words text-2xl font-semibold tracking-tight">{title}</h1>
        {chips && <div className="flex flex-wrap items-center gap-1.5">{chips}</div>}
        {meta && <div className="text-xs text-muted-foreground">{meta}</div>}
      </div>
    </div>
    {children}
  </header>
);

/** The body of a knowledge page: the header, then its sections, padded like mikro's detail pages. */
export const PageBody = ({ children }: { children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-6 px-3 pb-6 pt-6">{children}</div>
);
