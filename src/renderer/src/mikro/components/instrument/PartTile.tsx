import { cn } from "@/core/util/utils";
import {
  Camera, Circle, Cog, FlipHorizontal2, Funnel, Layers, Lightbulb, type LucideIcon, Magnet, Microscope, Move3d, Radar, RefreshCw,
  ScanLine, Search, Split, Zap,
} from "lucide-react";
import { createElement } from "react";

const ICONS: Record<string, LucideIcon | undefined> = {
  OBJECTIVE: Search,
  LASER: Zap,
  LAMP: Lightbulb,
  CAMERA: Camera,
  CCD: Camera,
  DETECTOR: Radar,
  FILTER: Funnel,
  BEAM_SPLITTER: Split,
  MIRROR: FlipHorizontal2,
  LENS: Layers,
  PINHOLE: Circle,
  APERTURE: Circle,
  CHANGER: RefreshCw,
  SCANNER: ScanLine,
  STAGE: Move3d,
  MAGNET: Magnet,
  BODY: Microscope,
  SCHEMATIC: Microscope,
};

/** What sort of part it is, as an icon. */
export const partIcon = (kind: string): LucideIcon => ICONS[kind] ?? Cog;

export const PartIcon = ({ kind, className }: { kind: string; className?: string }) =>
  createElement(partIcon(kind), { className: cn("size-3.5 shrink-0 text-muted-foreground", className), "aria-hidden": true });

export const PartTile = ({ kind }: { kind: string }) => (
  <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/40">
    <PartIcon kind={kind} className="size-6" />
  </div>
);
