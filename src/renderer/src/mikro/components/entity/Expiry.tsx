import { cn } from "@/core/util/utils";
import { expiryOf } from "./expiryDates";

const TONE = { expired: "text-destructive", soon: "text-primary", later: "text-muted-foreground" } as const;

/** How far off an expiry is, alone: beside a date shown elsewhere (an editable cell). */
export const ExpiryHint = ({ on }: { on: string | null | undefined }) => {
  if (!on) return null;
  const { text, tone } = expiryOf(on);
  return <span className={cn("text-xs", TONE[tone])}>{text}</span>;
};

/** An expiry date, and how far off it is: red once it has passed, highlighted within thirty days. */
export const Expiry = ({ on, className }: { on: string | null | undefined; className?: string }) => {
  if (!on) return <span className="text-muted-foreground">—</span>;
  const { text, tone } = expiryOf(on);
  return (
    <span className={cn("flex flex-col leading-tight", className)}>
      <span className="tabular-nums">{on}</span>
      <span className={cn("text-xs", TONE[tone])}>{text}</span>
    </span>
  );
};
