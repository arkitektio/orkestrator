import { CopyButton } from "@/core/ui/copy-button";
import { cn } from "@/core/util/utils";
import type { ReactNode } from "react";

/** Benchling's field box: small uppercase labels over values, in columns. Empty values are dropped. */
export const PropertyGrid = ({
  rows,
  columns = 2,
  className,
}: {
  rows: [label: string, value: ReactNode][];
  columns?: 1 | 2 | 3;
  className?: string;
}) => {
  const shown = rows.filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== false);
  if (shown.length === 0) return null;
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-3",
        columns === 1 && "grid-cols-1",
        columns === 2 && "grid-cols-1 sm:grid-cols-2",
        columns === 3 && "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {shown.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 min-w-0 break-words text-sm">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

/** A section of a detail page, headed like the Mikro home's sections. `flush` lets a table reach the frame's edges. */
export const Panel = ({
  title,
  count,
  actions,
  flush,
  plain,
  children,
  className,
}: {
  title: ReactNode;
  count?: number;
  actions?: ReactNode;
  flush?: boolean;
  /** No frame: a quiet heading and the content right under it, set apart by the page's space alone. */
  plain?: boolean;
  children: ReactNode;
  className?: string;
}) => (
  <section className={cn("flex min-w-0 flex-col", className)}>
    <div className={cn("flex min-h-7 items-center justify-between gap-2 px-0.5", plain ? "mb-1" : "mb-2")}>
      <h2
        className={cn(
          "flex items-center gap-1.5",
          plain ? "text-sm font-medium" : "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
        )}
      >
        {title}
        {count !== undefined && <span className="font-normal tabular-nums text-muted-foreground">{count}</span>}
      </h2>
      {actions && <div className="flex items-center gap-1">{actions}</div>}
    </div>
    {plain ? (
      <div className="min-w-0 px-0.5">{children}</div>
    ) : (
      <div className={cn("min-w-0 overflow-hidden rounded-xl border border-border/50 bg-muted/20", !flush && "p-3")}>{children}</div>
    )}
  </section>
);

/** A copyable mono chip: an id, a reference, a key. */
export const IdChip = ({ value, label }: { value: string; label?: string }) => (
  <span className="inline-flex items-center gap-0.5 rounded border border-border bg-muted/60 py-0 pl-1.5 font-mono text-[0.7rem] text-muted-foreground">
    {label ?? value}
    <CopyButton value={value} title={`Copy ${value}`} className="size-5" />
  </span>
);

/** A quiet pill: a kind, a category, a version. */
export const Chip = ({ children, className, title }: { children: ReactNode; className?: string; title?: string }) => (
  <span
    className={cn("inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[0.7rem] text-muted-foreground", className)}
    title={title}
  >
    {children}
  </span>
);

export type RecordStatus = "current" | "corrected" | "retracted" | "retraction";

const STATUS: Record<RecordStatus, { label: string; className: string }> = {
  current: { label: "Current", className: "border-primary/30 bg-primary/10 text-primary" },
  corrected: { label: "Corrected", className: "border-border bg-muted text-muted-foreground" },
  retracted: { label: "Retracted", className: "border-destructive/30 bg-destructive/10 text-destructive" },
  retraction: { label: "Retraction", className: "border-destructive/30 bg-destructive/10 text-destructive" },
};

export const StatusChip = ({ status }: { status: RecordStatus }) => (
  <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[0.7rem] font-medium", STATUS[status].className)}>
    {STATUS[status].label}
  </span>
);

/** `2026-11-04 10:00`, mono; the full time on hover. */
export const When = ({ at, time = false }: { at?: string | null; time?: boolean }) => {
  if (!at) return <span className="text-xs text-muted-foreground">unknown</span>;
  const date = new Date(at);
  const day = date.toLocaleDateString("sv-SE");
  const clock = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <time dateTime={at} title={date.toLocaleString()} className="font-mono text-xs tabular-nums text-muted-foreground">
      {day}
      {time && ` ${clock}`}
    </time>
  );
};

/** A muted dash for a cell with nothing in it. */
export const None = () => <span className="text-muted-foreground/60">—</span>;

/** A user as people know them. */
export const who = (user?: { sub: string; preferredUsername?: string | null } | null) => user?.preferredUsername || user?.sub;
