import type { ReactNode } from "react";

export type InfoRow = [label: string, value: ReactNode];

const shown = ([, value]: InfoRow) => value !== null && value !== undefined && value !== "" && value !== false;

/** The Info tab of a knowledge page, laid out like mikro's info rails: name, then one block per fact. */
export const InfoRail = ({
  title,
  description,
  rows,
  children,
}: {
  title: ReactNode;
  description?: string | null;
  rows: InfoRow[];
  children?: ReactNode;
}) => (
  <div className="flex flex-col gap-4 overflow-y-auto p-4">
    <div className="flex flex-col gap-1">
      <div className="break-words text-lg font-semibold">{title}</div>
      {description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{description}</p>}
    </div>
    {rows.filter(shown).map(([label, value]) => (
      <div key={label} className="flex flex-col gap-1">
        <div className="text-xs font-semibold">{label}</div>
        <div className="break-words text-xs text-muted-foreground">{value}</div>
      </div>
    ))}
    {children}
  </div>
);
