import type { ReactNode } from "react";

export type InfoRow = [label: string, value: ReactNode];

const shown = ([, value]: InfoRow) => value !== null && value !== undefined && value !== "" && value !== false;

/** One fact of an info rail: its label, then what it is. */
export const InfoBlock = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1">
    <div className="text-xs font-semibold">{label}</div>
    <div className="break-words text-xs text-muted-foreground">{children}</div>
  </div>
);

/**
 * The Info tab of a knowledge page, laid out like mikro's info rails: name, then one block per
 * fact. `lead` goes right under the name, before the facts (a drawing that says more than they
 * do); `children` after them.
 */
export const InfoRail = ({
  title,
  description,
  rows,
  lead,
  children,
}: {
  title: ReactNode;
  description?: string | null;
  rows: InfoRow[];
  lead?: ReactNode;
  children?: ReactNode;
}) => (
  <div className="flex flex-col gap-4 overflow-y-auto p-4">
    <div className="flex flex-col gap-1">
      <div className="break-words text-lg font-semibold">{title}</div>
      {description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{description}</p>}
    </div>
    {lead}
    {rows.filter(shown).map(([label, value]) => (
      <InfoBlock key={label} label={label}>
        {value}
      </InfoBlock>
    ))}
    {children}
  </div>
);
