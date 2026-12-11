import {
  Bean,
  Bird,
  Bone,
  Brain,
  Bug,
  Cat,
  CircleDashed,
  Dna,
  Dog,
  Droplets,
  Egg,
  Eye,
  Fish,
  GitBranch,
  Grid3x3,
  Heart,
  Layers,
  Leaf,
  type LucideIcon,
  Pill,
  Rabbit,
  Rat,
  Sprout,
  Squirrel,
  Syringe,
  Turtle,
  User,
  Waypoints,
  Worm,
  Zap,
} from "lucide-react";
import { cn } from "@/core/util/utils";
import { KindCategory } from "../../api/graphql";
import { CATEGORY_ICON, IconTile } from "../knowledge/icons";
import { KindSymbol, type KindWithSymbol } from "./KindSymbol";

/**
 * Every kind has a symbol: one read off its name (a mouse is a mouse, a slice
 * is a stack of layers), else its category's. Worked out here, not stored, so
 * a kind nobody named in a way we know still gets its category's picture.
 */
const BY_WORD: readonly [RegExp, LucideIcon][] = [
  [/\b(mouse|mice|rat|rats|rodent|hamster|gerbil)\b/, Rat],
  [/\b(rabbit|hare)\b/, Rabbit],
  [/\b(zebrafish|fish|medaka|larva|larvae)\b/, Fish],
  [/\b(fly|flies|drosophila|insect|bee|mosquito)\b/, Bug],
  [/\b(worm|elegans|nematode)\b/, Worm],
  [/\b(chick|chicken|bird|finch|quail)\b/, Bird],
  [/\b(frog|xenopus|turtle|axolotl)\b/, Turtle],
  [/\b(dog|canine)\b/, Dog],
  [/\b(cat|feline)\b/, Cat],
  [/\b(monkey|macaque|marmoset|primate|squirrel|ferret)\b/, Squirrel],
  [/\b(human|patient|donor|person|participant|volunteer)\b/, User],
  [/\b(plant|arabidopsis|leaf|leaves)\b/, Leaf],
  [/\b(seedling|root|sprout|shoot)\b/, Sprout],
  [/\b(embryo|embryos|egg|oocyte|zygote)\b/, Egg],
  [/\b(brain|cortex|hippocampus|cerebellum|hemisphere)\b/, Brain],
  [/\b(heart|cardiac)\b/, Heart],
  [/\b(bone|skull|femur)\b/, Bone],
  [/\b(eye|retina)\b/, Eye],
  [/\b(kidney|liver|organ|organoid|spheroid)\b/, Bean],
  [/\b(slice|slices|section|sections|layer|coverslip|slide)\b/, Layers],
  [/\b(well|wells|plate|dish|grid)\b/, Grid3x3],
  [/\b(neuron|neurons|synapse|circuit)\b/, Waypoints],
  [/\b(dendrite|axon|branch|spine|process)\b/, GitBranch],
  [/\b(nucleus|nuclei|soma|cell|cells|vesicle|organelle|mitochondri\w*)\b/, CircleDashed],
  [/\b(dna|rna|gene|plasmid|virus|aav|vector|construct|genotype|line|strain)\b/, Dna],
  [/\b(blood|serum|plasma|culture|medium|buffer|solution)\b/, Droplets],
  [/\b(drug|compound|inhibitor|agonist|antagonist|toxin)\b/, Pill],
  [/\b(injection|dose)\b/, Syringe],
  [/\b(electrode|probe|stimulus|stimulation)\b/, Zap],
];

type KindLike = { key?: string | null; label?: string | null; category: KindCategory };

/** A kind as a tile draws it: by its own symbol when it has one (and its id says which). */
type TileKind = KindLike & Partial<KindWithSymbol>;

/** A kind's symbol: by a word of its name or key, else its category's. */
export const kindIcon = (kind: KindLike): LucideIcon => {
  // "PyramidalCell" and "pyramidal_cell" read as words too.
  const words = `${kind.label ?? ""} ${kind.key ?? ""}`
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_\-./]+/g, " ")
    .toLowerCase();
  // A reagent keeps the flask: "Mouse IgG" is not a mouse.
  if (kind.category !== KindCategory.Reagent) {
    for (const [pattern, icon] of BY_WORD) if (pattern.test(words)) return icon;
  }
  return CATEGORY_ICON[kind.category];
};

/** The tile's box, the same as `IconTile`'s, for a kind drawn by its own symbol. */
const SYMBOL_TILE = {
  sm: "h-5 w-5 rounded-md p-px",
  md: "h-7 w-7 rounded-md p-0.5",
  lg: "h-11 w-11 rounded-lg p-1",
} as const;

/**
 * The kind in a square tile: its own symbol (a LOGO blok, `KindSymbol`) when
 * it has one, else the icon read off its name or category.
 */
export const KindTile = ({ kind, size = "md", className }: { kind: TileKind; size?: "sm" | "md" | "lg"; className?: string }) => {
  if (kind.id && kind.symbol) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center overflow-hidden border border-border bg-muted",
          SYMBOL_TILE[size],
          className,
        )}
      >
        <KindSymbol kind={{ id: kind.id, symbol: kind.symbol }} className="size-full" />
      </span>
    );
  }
  return <IconTile icon={kindIcon(kind)} size={size} className={className} />;
};
