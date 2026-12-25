import { cn } from "@/core/util/utils";
import { Dna, Droplet, FlaskConical, Hexagon, Sparkles } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { KindSource } from "../../api/graphql";
import type { ReagentType } from "./reagentTypes";

export type Glyph = ComponentType<{ className?: string }>;

const stroke: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

/** An antibody as everyone draws it: the Y, with its light chains beside the arms. */
export const AntibodyIcon = ({ className }: { className?: string }) => (
  <svg {...stroke} className={className} aria-hidden>
    <path d="M12 21v-9" />
    <path d="M12 12 7 5" />
    <path d="M12 12l5-7" />
    <path d="M8.5 13.5 4 7.5" />
    <path d="M15.5 13.5 20 7.5" />
  </svg>
);

/** The same Y with something on its stem: a secondary, which usually carries a dye. */
export const ConjugatedAntibodyIcon = ({ className }: { className?: string }) => (
  <svg {...stroke} className={className} aria-hidden>
    <path d="M12 17v-5" />
    <path d="M12 12 7 5" />
    <path d="M12 12l5-7" />
    <path d="M8.5 13.5 4 7.5" />
    <path d="M15.5 13.5 20 7.5" />
    <circle cx="12" cy="19.5" r="2" fill="currentColor" />
  </svg>
);

export const REAGENT_ICON: Record<ReagentType, Glyph> = {
  primary: AntibodyIcon,
  secondary: ConjugatedAntibodyIcon,
  dye: Droplet,
  protein: Sparkles,
  dna: Dna,
  // A benzene ring.
  molecule: Hexagon,
  other: FlaskConical,
};

export const SOURCE_ICON: Record<KindSource, Glyph> = {
  [KindSource.AntibodyRegistry]: AntibodyIcon,
  [KindSource.Fpbase]: Sparkles,
  [KindSource.Pubchem]: Hexagon,
  [KindSource.Uniprot]: Dna,
};

/** A square mark for a reagent, sized like the knowledge pages' `IconTile`. */
export const GlyphTile = ({ icon: Icon, size = "md", className }: { icon: Glyph; size?: "sm" | "md" | "lg"; className?: string }) => (
  <span
    className={cn(
      "inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground",
      size === "sm" && "h-5 w-5 [&_svg]:h-3 [&_svg]:w-3",
      size === "md" && "h-7 w-7 [&_svg]:h-4 [&_svg]:w-4",
      size === "lg" && "h-11 w-11 rounded-lg [&_svg]:h-6 [&_svg]:w-6",
      className,
    )}
  >
    <Icon />
  </span>
);

export type IconChoice<V extends string> = { value: V; label: string; hint?: string; icon: Glyph };

/**
 * One of a few things, picked by its picture: a row of tiles, each an icon over
 * a word. `compact` is the one-line form (icon beside the word) for a choice
 * that is not the dialog's main question.
 */
export const IconChoices = <V extends string>({
  label,
  options,
  value,
  onChange,
  compact,
}: {
  /** What is being chosen, for screen readers. */
  label: string;
  options: readonly IconChoice<V>[];
  /** None yet: nothing is picked. */
  value: V | undefined;
  onChange: (value: V) => void;
  compact?: boolean;
}) => (
  <div
    role="radiogroup"
    aria-label={label}
    className={compact ? "flex flex-wrap gap-1.5" : "grid grid-cols-2 gap-2 sm:grid-cols-3"}
  >
    {options.map(({ value: option, label: name, hint, icon: Icon }) => {
      const picked = option === value;
      return (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={picked}
          title={compact ? hint : undefined}
          onClick={() => onChange(option)}
          className={cn(
            "border text-left transition-colors hover:bg-muted/60",
            compact
              ? "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs"
              : "flex flex-col items-start gap-1.5 rounded-lg p-2.5 text-sm",
            picked ? "border-primary bg-primary/10 text-foreground hover:bg-primary/15" : "border-border text-muted-foreground",
          )}
        >
          <Icon className={compact ? "size-3.5" : "size-5"} />
          <span className={cn("font-medium", picked && "text-foreground")}>{name}</span>
          {!compact && hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </button>
      );
    })}
  </div>
);
