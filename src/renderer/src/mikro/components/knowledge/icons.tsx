import { cn } from "@/core/util/utils";
import {
  Box,
  Briefcase,
  CircleDot,
  ClipboardList,
  FlaskConical,
  type LucideIcon,
  MapPin,
  PawPrint,
  ScanLine,
  Syringe,
  TestTube,
} from "lucide-react";
import { KindCategory } from "../../api/graphql";

export const CATEGORY_ICON: Record<KindCategory, LucideIcon> = {
  [KindCategory.Subject]: PawPrint,
  [KindCategory.Specimen]: TestTube,
  [KindCategory.Structure]: CircleDot,
  [KindCategory.Region]: MapPin,
  [KindCategory.Reagent]: FlaskConical,
  [KindCategory.Other]: Box,
};

/** The icons of the knowledge objects that are not entities. */
export const OBJECT_ICON = {
  protocol: ClipboardList,
  event: Syringe,
  measurement: ScanLine,
  project: Briefcase,
} satisfies Record<string, LucideIcon>;

/** A square icon tile: the object's mark, in the header and in table rows. */
export const IconTile = ({ icon: Icon, size = "md", className }: { icon: LucideIcon; size?: "sm" | "md" | "lg"; className?: string }) => (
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

export const CategoryTile = ({ category, size }: { category: KindCategory; size?: "sm" | "md" | "lg" }) => (
  <IconTile icon={CATEGORY_ICON[category]} size={size} />
);
