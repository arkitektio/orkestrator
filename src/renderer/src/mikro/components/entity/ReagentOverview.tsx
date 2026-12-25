import { fluorescencesOf } from "./behaviours";
import { MikroEntityKind } from "@/core/linkers";
import { CopyButton } from "@/core/ui/copy-button";
import { ArrowDown, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { BehaviourType, type DetailEntityKindFragment, type KindRefFragment } from "../../api/graphql";
import { InfoBlock } from "../knowledge/InfoRail";
import { StructureView } from "./KindStructure";
import { MoleculeView3D } from "./molecule3d/MoleculeView3D";
import { toNanometers, wavelengthToColor } from "../lightpath/lightPathModel";
import { GlyphTile, type Glyph, REAGENT_ICON, SOURCE_ICON } from "./reagentIcons";
import { citeIdentifier, reagentStory, type ReagentType } from "./reagentTypes";

/** The visible band the peak bar spans, with a little ultraviolet and infrared either side. */
const BAND = { from: 340, to: 780 };
const STOPS = Array.from({ length: 12 }, (_, index) => BAND.from + ((BAND.to - BAND.from) * index) / 11);
const RAINBOW = `linear-gradient(to right, ${STOPS.map(wavelengthToColor).join(", ")})`;

const place = (nm: number) => `${Math.min(100, Math.max(0, ((nm - BAND.from) / (BAND.to - BAND.from)) * 100))}%`;

const Peak = ({ nm, label, above }: { nm: number; label: string; above?: boolean }) => (
  <div className="absolute flex -translate-x-1/2 flex-col items-center" style={{ left: place(nm), [above ? "bottom" : "top"]: "100%" }}>
    {!above && <span className="h-2 w-px bg-foreground/60" />}
    <span className="whitespace-nowrap text-[0.625rem] leading-tight text-muted-foreground">
      {label} <span className="font-mono text-foreground">{Math.round(nm)} nm</span>
    </span>
    {above && <span className="h-2 w-px bg-foreground/60" />}
  </div>
);

/**
 * Where a fluorophore is excited and where it fluoresces, on the colours
 * themselves. Two peaks, not spectra: that is all a kind records.
 */
export const PeakBar = ({ excitation, emission }: { excitation?: string | null; emission?: string | null }) => {
  const ex = toNanometers(excitation);
  const em = toNanometers(emission);
  if (ex === null && em === null) return null;
  return (
    <div className="px-10 py-6">
      <div className="relative h-2.5 rounded-full" style={{ background: RAINBOW }} role="img" aria-label="Excitation and emission peaks">
        {ex !== null && <Peak nm={ex} label="excited at" above />}
        {em !== null && <Peak nm={em} label="fluoresces at" />}
      </div>
    </div>
  );
};

const KindNode = ({ kind, icon, children }: { kind: KindRefFragment; icon: Glyph; children?: ReactNode }) => (
  // Smart's box is a size container (width from outside, never from its content): here it is
  // sized by its content, so it would collapse and wrap the name letter by letter.
  <MikroEntityKind.Smart object={kind} className="[container-type:normal]!">
    <MikroEntityKind.DetailLink
      object={kind}
      className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/60 py-1.5 pl-1.5 pr-3 text-sm text-foreground hover:bg-muted/60"
    >
      <GlyphTile icon={icon} size="md" />
      <span className="min-w-0 break-words font-medium">{children ?? kind.label}</span>
    </MikroEntityKind.DetailLink>
  </MikroEntityKind.Smart>
);

/** The word between two boxes of the drawing, read downwards. */
const Joint = ({ label }: { label: string }) => (
  <div className="flex items-center gap-1.5 pl-4 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
    <ArrowDown className="size-3" />
    {label}
  </div>
);

/**
 * What a reagent does, drawn the way it is explained at the bench, top to bottom for the
 * Info sidebar: what it carries, itself (and where it was raised), what it binds; where it
 * fluoresces under that. Renders nothing for a reagent that has none of these yet.
 */
export const ReagentOverview = ({ kind, type }: { kind: DetailEntityKindFragment; type: ReagentType }) => {
  const story = reagentStory<KindRefFragment>(kind);
  const fluorescences = fluorescencesOf(kind);
  const encoded = kind.behaviours.filter((b) => b.type === BehaviourType.Encodes && b.target);
  const bonded = encoded.length > 0 || story.binds.length > 0 || story.carries.length > 0 || !!story.host;
  if (!bonded && fluorescences.length === 0) return null;
  const Icon = REAGENT_ICON[type];

  return (
    <InfoBlock label="What it does">
      <div className="flex flex-col gap-2">
        {bonded && (
          <div className="flex flex-col gap-1.5">
            {story.carries.length > 0 && (
              <>
                {story.carries.map((carried) => (
                  <KindNode key={carried.id} kind={carried} icon={REAGENT_ICON.protein} />
                ))}
                <Joint label="carried by" />
              </>
            )}
            <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 py-1.5 pl-1.5 pr-3 text-sm text-foreground">
              <GlyphTile icon={Icon} size="md" className="border-primary/40 bg-background/60 text-foreground" />
              <span className="flex min-w-0 flex-col">
                <span className="break-words font-medium">{kind.label}</span>
                {story.host && (
                  <span className="text-xs text-muted-foreground">
                    raised in{" "}
                    <MikroEntityKind.DetailLink object={story.host.kind} className="text-foreground hover:underline">
                      {story.host.species}
                    </MikroEntityKind.DetailLink>
                  </span>
                )}
              </span>
            </div>
            {encoded.length > 0 && (
              <>
                <Joint label="encodes" />
                {encoded.map((b) => (
                  <KindNode key={b.id} kind={b.target!} icon={REAGENT_ICON.protein}>
                    {b.target!.label}
                    {b.promoter && <span className="block text-xs font-normal text-muted-foreground">under {b.promoter.label}</span>}
                  </KindNode>
                ))}
              </>
            )}
            {story.binds.length > 0 && (
              <>
                <Joint label="binds" />
                {story.binds.map((bound) => (
                  <KindNode key={bound.id} kind={bound} icon={/\bIg[GMAYE]\b/i.test(bound.label) ? REAGENT_ICON.primary : REAGENT_ICON.other} />
                ))}
              </>
            )}
          </div>
        )}
        {fluorescences.map((fluorescence) => (
          <PeakBar key={fluorescence.id} excitation={fluorescence.excitation} emission={fluorescence.emission} />
        ))}
      </div>
    </InfoBlock>
  );
};

/**
 * A small molecule's structure for the Info sidebar: in 3D, on paper, and as SMILES to copy.
 * Renders nothing for a kind without one.
 */
export const KindStructureInfo = ({ smiles }: { smiles?: string | null }) =>
  smiles ? (
    <InfoBlock label="Structure">
      <div className="flex flex-col gap-2">
        <MoleculeView3D smiles={smiles} height={220} />
        <div className="max-w-full overflow-x-auto">
          <StructureView smiles={smiles} />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <GlyphTile icon={REAGENT_ICON.molecule} size="sm" />
          <span className="min-w-0 break-all font-mono text-xs text-muted-foreground">{smiles}</span>
          <CopyButton value={smiles} title="Copy the structure (SMILES)" />
        </div>
      </div>
    </InfoBlock>
  ) : null;

/** Where a kind is listed: one chip per database entry, cited as a methods section would, opening its page. */
export const ListedIn = ({ identifiers }: { identifiers: DetailEntityKindFragment["identifiers"] }) => (
  <>
    {identifiers.map((identifier) => {
      const Icon = SOURCE_ICON[identifier.source];
      return (
        <a
          key={`${identifier.source}:${identifier.accession}`}
          href={identifier.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 font-mono text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Icon className="size-3" />
          {citeIdentifier(identifier)}
          <ExternalLink className="size-3" />
        </a>
      );
    })}
  </>
);
