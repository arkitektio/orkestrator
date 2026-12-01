import { intoScene } from "@/mikro/lib/scene/sceneLayerCache";
import { MikroGuard } from "@/mikro/api/funcs";
import { useDialogError } from "@/core/dialogs/DialogError";
import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Checkbox } from "@/core/ui/checkbox";
import { ChoicesField } from "@/core/forms/ChoicesField";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { SwitchField } from "@/core/forms/SwitchField";
import { Button } from "@/core/ui/button";
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle,
} from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/core/ui/select";
import {
  describeLens,
  LENS_KINDS,
  type LensContainerRef,
  type LensTypename,
} from "@/mikro/lenses";
import { useLensRegistry } from "@/mikro/lib/lenses/useLensRegistry";
import { modifierSpecsOf, spatialSpecOf } from "@/mikro/specs";
import {
  Box,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Shapes,
  Share2,
  Spline,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import {
  ColorMap,
  ColorSourceKind,
  ColumnRole,
  PhasorColorMode,
  ProjectionMode,
  useAddLayerChannelsQuery,
  useAddLayerLensCapabilitiesQuery,
  useAddLayerTemplateSceneQuery,
  useAddLayerLineageQuery,
  useAddLayerReachableQuery,
  useAddLayerWindowLensesQuery,
  useAddLayerParentSpacesQuery,
  useAddLayerWorldGraphQuery,
  useCreateAnnotationLayerMutation,
  useCreateIntensityLayerMutation,
  useCreateLabelLayerMutation,
  useCreateMeshLayerMutation,
  useCreateFixtureLayerMutation,
  useCreateNetworkLayerMutation,
  useCreatePhasorLayerMutation,
  useCreatePointLayerMutation,
  useCreateRgbLayerMutation,
  useCreateTrackLayerMutation,
  useCreateVectorLayerMutation,
  useCreateVolumeLayerMutation,
  useGetLensPhasorQuery,
  type Blending,
  type LayerLensFragment,
} from "../api/graphql";
import {
  AnnotationEntry,
  Capabilities,
  DatasetEntry,
  Entry,
  LAYER_KIND_INFO,
  LayerKind,
  MeshEntry,
  FixtureEntry,
  NetworkEntry,
  Section,
  Source,
  SpaceRef,
  TABLE_KIND_INFO,
  TableEntry,
  TableKind,
  buildSections,
  lensCandidateOf,
  type LensCandidate,
} from "./addLayer/candidates";
import {
  extentOf,
  stagedFromLayers,
  suggestLensKinds,
  suggestTableKinds,
  type Evidence,
  type LensSuggestion,
  type Relation,
  type StagedScene,
} from "./addLayer/engine";
import { channelRows, initialPick, lookOf, type ChannelRow } from "./addLayer/channels";
import { capabilitiesFrom } from "./addLayer/stageLens";
import {
  channelLensOf,
  lensLayerRequest,
  resolveLensLayerLenses,
  type LensLayerLenses,
} from "./addLayer/lensLayer";
import {
  graphFromComponent,
  datasetKey,
  graphFromLineage,
  parentSpaceIds,
  mergeGraphs,
  type DerivationGraph,
} from "./addLayer/spaceGraph";


// No success toast: the new layer appears in the scene.
const DIALOG_OPTIONS = {
  errorTitle: "Couldn't add the layer",
};

/**
 * Said, in the dialog, when the lens a layer is to be made from could not be
 * found or made.
 */
const useLensFailed = () => {
  const { report } = useDialogError();
  return (error: unknown) => report(error, DIALOG_OPTIONS.errorTitle);
};

/**
 * The lens a container row's layer is made from. A layer draws a LENS, never a
 * container: the selection picked on the row, else the container's whole lens —
 * which the row carries (`fullLens`), and which is asked for only when it did
 * not.
 */
const useContainerLens = () => {
  const registry = useLensRegistry();
  return (
    picked: string | null,
    whole: string | null | undefined,
    container: LensContainerRef,
  ): Promise<string> =>
    picked || whole ? Promise.resolve((picked || whole) as string) : registry.ensureWholeLens(container);
};

const kindButton = (active: boolean) =>
  `rounded border px-3 py-1 text-sm transition-colors ${
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-input hover:bg-accent"
  }`;

/** Where an entry lives — a caption, since the picker no longer groups by it. */
const SpaceCaption = (props: { space: SpaceRef }) =>
  props.space.isWorld ? (
    <span>{"in this scene's world"}</span>
  ) : (
    <span>in {props.space.name}</span>
  );

/**
 * Why the engine chose what it chose: one line per piece of evidence for the
 * chosen kind, then what it saw but could not act on — a lineage that says
 * "mask" where the server will not draw one, or a parent it has not reached
 * yet. Muted, because it is a justification and not a control.
 */
const EvidenceList = (props: {
  evidence: readonly Evidence[];
  notes: readonly Evidence[];
  loading?: boolean;
}) => {
  if (!props.evidence.length && !props.notes.length && !props.loading) return null;
  return (
    <ul className="flex flex-col gap-0.5 border-t border-input pt-2 text-xs text-muted-foreground">
      {props.evidence.map((item, index) => (
        <li key={`${item.rule}-${index}`} className="flex gap-1.5">
          <span aria-hidden className="text-primary/70">·</span>
          <span>{item.summary}</span>
        </li>
      ))}
      {props.notes.map((item, index) => (
        <li key={`note-${item.rule}-${index}`} className="flex gap-1.5 italic">
          <span aria-hidden>·</span>
          <span>
            {item.summary}
            {item.kind && item.kind in LAYER_KIND_INFO
              ? ` — but it cannot be drawn as ${LAYER_KIND_INFO[item.kind as LayerKind].title.toLowerCase()} here`
              : ""}
          </span>
        </li>
      ))}
      {props.loading && (
        <li className="flex gap-1.5 italic">
          <span aria-hidden>·</span>
          <span>looking further up its lineage…</span>
        </li>
      )}
    </ul>
  );
};

/**
 * What a thing becomes, stated rather than asked.
 *
 * The inferred kind is the answer; the alternatives exist for the case where the
 * inference is not what someone wanted, and stay folded away until then. A
 * source with only one possible kind shows a sentence and no control at all.
 * The evidence behind the answer sits under it, so a surprising default can be
 * read before it is overridden.
 */
const InferredKind = <K extends string>(props: {
  kinds: readonly K[];
  info: Record<K, { title: string; description: string }>;
  value: K;
  onChange: (kind: K) => void;
  evidence?: readonly Evidence[];
  notes?: readonly Evidence[];
  loading?: boolean;
  /** Kinds the evidence argued for but the server would refuse, with why. */
  blocked?: readonly { kind: K; reason: string }[];
}) => {
  const [open, setOpen] = useState(false);
  const chosen = props.info[props.value];

  return (
    <div className="flex flex-col gap-2 rounded border border-input p-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium">{chosen.title}</div>
          <div className="text-xs text-muted-foreground">
            {chosen.description}
          </div>
        </div>
        {(props.kinds.length > 1 || !!props.blocked?.length) && (
          <button
            type="button"
            onClick={() => setOpen((was) => !was)}
            className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {open ? "never mind" : "show it differently"}
          </button>
        )}
      </div>
      {open && (
        <div className="flex flex-wrap gap-2 border-t border-input pt-2">
          {props.kinds.map((kind) => (
            <button
              key={kind}
              type="button"
              className={kindButton(kind === props.value)}
              title={props.info[kind].description}
              onClick={() => {
                props.onChange(kind);
                setOpen(false);
              }}
            >
              {props.info[kind].title}
            </button>
          ))}
          {props.blocked?.map((item) => (
            <button
              key={`blocked-${item.kind}`}
              type="button"
              disabled
              className={`${kindButton(false)} cursor-not-allowed opacity-50`}
              title={item.reason}
            >
              {props.info[item.kind].title}
            </button>
          ))}
        </div>
      )}
      <EvidenceList
        evidence={props.evidence ?? []}
        notes={props.notes ?? []}
        loading={props.loading}
      />
    </div>
  );
};

/** How a row relates to what the scene already draws, as a caption. */
const RelationCaption = (props: { relation: Relation | null }) => {
  if (!props.relation) return null;
  const emphasised = props.relation.kind !== "staged";
  return (
    <span className={emphasised ? "text-primary/80" : ""}>
      {props.relation.summary}
    </span>
  );
};

/** What this row would become, in one word. */
const Badge = (props: { children: string }) => (
  <span className="shrink-0 rounded-full border border-input px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
    {props.children}
  </span>
);

const EntryRow = (props: {
  icon: LucideIcon;
  title: string;
  subtitle?: React.ReactNode;
  badge?: string;
  /** How it relates to the scene — a second caption line, when there is one. */
  relation?: Relation | null;
  onClick: () => void;
  /** Rendered before the badge — the expander on a multi-lens dataset. */
  trailing?: React.ReactNode;
}) => (
  <div className="flex items-center gap-2 rounded border border-input transition-colors hover:bg-accent">
    <button
      type="button"
      onClick={props.onClick}
      className="flex min-w-0 flex-1 items-center gap-2 p-2 text-left"
    >
      <props.icon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{props.title}</div>
        {props.subtitle && (
          <div className="truncate text-xs text-muted-foreground">
            {props.subtitle}
          </div>
        )}
        {props.relation && (
          <div className="truncate text-xs text-muted-foreground">
            <RelationCaption relation={props.relation} />
          </div>
        )}
      </div>
      {props.relation?.kind === "staged" && <Badge>in scene</Badge>}
      {props.badge && <Badge>{props.badge}</Badge>}
    </button>
    {props.trailing}
  </div>
);

/**
 * A dataset, and — only when there is more than one — the lenses onto it.
 *
 * The entry itself adds the first lens, which sorting has made the unsliced one:
 * that is what someone means by "the dataset". A dataset with a single lens
 * renders no children at all, since a lone child row saying "full" is the
 * clutter this picker exists to be rid of.
 */
const DatasetEntryView = (props: {
  entry: DatasetEntry;
  onSelect: (source: Source) => void;
}) => {
  const { entry } = props;
  const [open, setOpen] = useState(false);
  const primary = entry.lenses[0];
  const spatial = spatialSpecOf(entry.specs);
  const modifiers = modifierSpecsOf(entry.specs);

  const subtitle = [
    ...(spatial ? [spatial.short] : []),
    ...modifiers.map((modifier) => modifier.short),
  ].join(" · ");

  return (
    <div className="flex flex-col gap-1">
      <EntryRow
        icon={spatial?.icon ?? ImageIcon}
        title={entry.name}
        subtitle={
          <>
            {subtitle && <span>{subtitle} · </span>}
            <SpaceCaption space={primary.space} />
          </>
        }
        badge={LAYER_KIND_INFO[primary.kinds[0]].title.toLowerCase()}
        relation={entry.relation}
        onClick={() =>
          props.onSelect({ kind: "lens", dataset: entry, option: primary })
        }
        trailing={
          entry.lenses.length > 1 && (
            <button
              type="button"
              onClick={() => setOpen((was) => !was)}
              className="flex shrink-0 items-center gap-1 self-stretch border-l border-input px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              {open ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )}
              {entry.lenses.length} lenses
            </button>
          )
        }
      />
      {open && entry.lenses.length > 1 && (
        <div className="flex flex-col gap-1 border-l border-input pl-3">
          {entry.lenses.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() =>
                props.onSelect({ kind: "lens", dataset: entry, option })
              }
              className="flex items-center gap-2 rounded border border-input/60 p-2 text-left transition-colors hover:bg-accent"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs">{option.label}</div>
                <div className="truncate text-[11px] text-muted-foreground">
                  <SpaceCaption space={option.space} />
                </div>
              </div>
              <Badge>{LAYER_KIND_INFO[option.kinds[0]].title.toLowerCase()}</Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const EntryView = (props: {
  entry: Entry;
  onSelect: (source: Source) => void;
}) => {
  const { entry } = props;
  switch (entry.kind) {
    case "dataset":
      return <DatasetEntryView entry={entry} onSelect={props.onSelect} />;
    case "mesh":
      return (
        <EntryRow
          icon={Shapes}
          title={entry.name}
          subtitle={
            <>
              {entry.secondary ? `${entry.secondary} · ` : ""}
              <SpaceCaption space={entry.space} />
            </>
          }
          badge="mesh"
          relation={entry.relation}
          onClick={() => props.onSelect({ kind: "mesh", entry })}
        />
      );
    case "model":
      return (
        <EntryRow
          icon={Box}
          title={entry.name}
          subtitle={<SpaceCaption space={entry.space} />}
          badge="Fixture"
          relation={entry.relation}
          onClick={() => props.onSelect({ kind: "model", entry })}
        />
      );
    case "network":
      return (
        <EntryRow
          icon={Share2}
          title={entry.name}
          subtitle={
            <>
              {entry.secondary ? `${entry.secondary} · ` : ""}
              <SpaceCaption space={entry.space} />
            </>
          }
          badge="network"
          relation={entry.relation}
          onClick={() => props.onSelect({ kind: "network", entry })}
        />
      );
    case "table":
      return (
        <EntryRow
          icon={Table2}
          title={entry.name}
          subtitle={
            <>
              {entry.secondary ? `${entry.secondary} · ` : ""}
              <SpaceCaption space={entry.space} />
            </>
          }
          badge={TABLE_KIND_INFO[entry.kinds[0]].title.toLowerCase()}
          relation={entry.relation}
          onClick={() => props.onSelect({ kind: "table", entry })}
        />
      );
    case "annotation":
      return (
        <EntryRow
          icon={Spline}
          title={entry.name}
          subtitle={
            <>
              {entry.secondary ? `${entry.secondary} · ` : ""}
              <SpaceCaption space={entry.space} />
            </>
          }
          badge="annotations"
          relation={entry.relation}
          onClick={() => props.onSelect({ kind: "annotation", entry })}
        />
      );
  }
};

const SectionView = (props: {
  section: Section;
  onSelect: (source: Source) => void;
}) => (
  <div className="flex flex-col gap-1">
    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
      {props.section.title}
    </div>
    {props.section.entries.map((entry) => (
      <EntryView key={entry.key} entry={entry} onSelect={props.onSelect} />
    ))}
  </div>
);

/** The choices a phasor layer asks for up front. */
const PHASOR_MODES = [
  { value: PhasorColorMode.Phase, label: "Phase lifetime (τφ)" },
  { value: PhasorColorMode.Modulation, label: "Modulation lifetime (τm)" },
  { value: PhasorColorMode.Average, label: "Average of both" },
];

/**
 * Step 2a: a lens becomes an image layer.
 *
 * Which kind is not asked — the engine already answered, from the server's
 * capability sets, the lens's structure and its lineage — so this step states
 * the answer, shows the evidence, and asks only what the answer itself needs
 * (a projection mode for a volume, a harmonic for a phasor). The other kinds
 * live behind the disclosure. The deeper lineage arrives a moment after the
 * step opens; the stated kind follows it unless someone has already chosen
 * otherwise by hand.
 *
 * The first frame's styling is the engine's too: the next unstaged channel of
 * a multichannel source in the composite's next colour, or the look a staged
 * sibling over the same values already has.
 */
const FRESH_LOOK = "__fresh__";

/**
 * The channels of a multichannel lens and the scene whose look they start
 * from: the lens' default scene, else another scene drawing it. Picking
 * another scene, or a fresh look, starts the ticks over.
 */
const useChannelPick = (lens: LensCandidate, scene: string, staged: StagedScene, enabled: boolean) => {
  const axis = lens.renderAxes?.intensity ?? null;
  const { data, loading } = useAddLayerChannelsQuery({
    variables: { lens: lens.id },
    skip: !enabled || !axis,
  });
  const info = data?.lens.__typename === "ArrayLens" ? data.lens : null;
  const others = (info?.scenes ?? []).filter((other) => other.id !== scene);
  const fallback =
    info?.defaultScene && info.defaultScene.id !== scene ? info.defaultScene.id : (others[0]?.id ?? null);
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  const chosen = choice === undefined ? fallback : choice;
  const own = chosen && chosen === info?.defaultScene?.id ? info.defaultScene : null;
  const { data: templateData } = useAddLayerTemplateSceneQuery({
    variables: { id: chosen ?? "" },
    skip: !chosen || !!own,
  });
  const templateScene = own ?? templateData?.scene ?? null;
  const template = useMemo(
    () => (templateScene ? stagedFromLayers(templateScene.layers) : null),
    [templateScene],
  );

  const rows = useMemo(
    () =>
      info && axis
        ? channelRows({
            lens,
            axis,
            nodeKey: datasetKey(lens.dataset.id),
            staged,
            anchors: info.activeAnchors,
            colors: info.displayColors,
            template,
          })
        : [],
    [info, axis, lens, staged, template],
  );
  const [ticked, setTicked] = useState<Set<number> | null>(null);
  const picked = useMemo(() => ticked ?? new Set(initialPick(rows)), [ticked, rows]);

  return {
    rows,
    picked,
    loading: enabled && loading,
    others: [
      ...(info?.defaultScene && info.defaultScene.id !== scene && !others.some((o) => o.id === info.defaultScene!.id)
        ? [info.defaultScene]
        : []),
      ...others,
    ],
    chosen,
    templateName: templateScene?.name ?? null,
    choose: (id: string | null) => {
      setChoice(id);
      setTicked(null);
    },
    toggle: (index: number, on: boolean) => {
      const next = new Set(picked);
      if (on) next.add(index);
      else next.delete(index);
      setTicked(next);
    },
  };
};

/** One row per channel: tick the ones to draw, one layer each. */
const ChannelChecklist = (props: { pick: ReturnType<typeof useChannelPick> }) => {
  const { pick } = props;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Channels: one layer each</span>
        {pick.others.length > 0 && (
          <Select
            value={pick.chosen ?? FRESH_LOOK}
            onValueChange={(value) => pick.choose(value === FRESH_LOOK ? null : value)}
          >
            <SelectTrigger className="h-7 w-56 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={FRESH_LOOK}>Fresh look</SelectItem>
              {pick.others.map((other) => (
                <SelectItem key={other.id} value={other.id}>
                  As in {other.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {pick.loading && !pick.rows.length && (
        <div className="text-xs text-muted-foreground">Loading channels…</div>
      )}
      {pick.rows.map((row) => (
        <label
          key={row.index}
          className={`flex items-center gap-2 rounded px-1.5 py-1 text-sm ${row.inScene ? "text-muted-foreground" : "cursor-pointer hover:bg-accent"}`}
        >
          <Checkbox
            checked={row.inScene || pick.picked.has(row.index)}
            disabled={row.inScene}
            onCheckedChange={(on) => pick.toggle(row.index, on === true)}
          />
          <span
            className="size-2.5 shrink-0 rounded-full ring-1 ring-border"
            style={{ background: row.color ?? "transparent" }}
          />
          <span className="min-w-0 flex-1 truncate">{row.label}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {row.inScene ? "in scene" : row.template && pick.templateName ? `as in ${pick.templateName}` : ""}
          </span>
        </label>
      ))}
    </div>
  );
};

const LensLayerForm = (props: {
  scene: string;
  source: Extract<Source, { kind: "lens" }>;
  /** The row's lens with the server's CURRENT answer for its axes: the row is a
   *  snapshot, and the axes may have arrived after it was clicked. */
  lens: LensCandidate;
  suggestion: LensSuggestion;
  lineageLoading: boolean;
  /** What the scene already draws: which channels are taken. */
  staged: StagedScene;
  onBack: () => void;
}) => {
  const { option } = props.source;
  const { suggestion, lens } = props;
  const registry = useLensRegistry();
  const lensFailed = useLensFailed();
  const [kind, setKind] = useState<LayerKind>(suggestion.kinds[0]);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched && suggestion.kinds[0]) setKind(suggestion.kinds[0]);
  }, [suggestion, touched]);

  const chosen = suggestion.suggestions.find((entry) => entry.kind === kind);
  const blocked = useMemo(() => {
    const seen = new Map<LayerKind, string>();
    for (const note of suggestion.notes) {
      if (note.kind && note.kind in LAYER_KIND_INFO && !seen.has(note.kind as LayerKind)) {
        seen.set(note.kind as LayerKind, `${note.summary} — the server will not draw it that way here`);
      }
    }
    return [...seen].map(([blockedKind, reason]) => ({ kind: blockedKind, reason }));
  }, [suggestion.notes]);
  const notes = suggestion.notes.filter((note) => !note.kind || !(note.kind in LAYER_KIND_INFO));

  const [createIntensity] = useCreateIntensityLayerMutation();
  const [createRgb] = useCreateRgbLayerMutation();
  const [createVolume] = useCreateVolumeLayerMutation();
  const [createLabel] = useCreateLabelLayerMutation();
  const [createVector] = useCreateVectorLayerMutation();
  const [createPhasor] = useCreatePhasorLayerMutation();

  const submitIntensity = useGraphQLDialog(createIntensity, DIALOG_OPTIONS);
  const submitRgb = useGraphQLDialog(createRgb, DIALOG_OPTIONS);
  const submitVolume = useGraphQLDialog(createVolume, DIALOG_OPTIONS);
  const submitLabel = useGraphQLDialog(createLabel, DIALOG_OPTIONS);
  const submitVector = useGraphQLDialog(createVector, DIALOG_OPTIONS);
  const submitPhasor = useGraphQLDialog(createPhasor, DIALOG_OPTIONS);

  // A multichannel lens drawn one channel at a time: a checklist, one layer per tick.
  const channelAxis = lens.renderAxes?.intensity ?? null;
  const multichannel =
    (kind === "INTENSITY" || kind === "VOLUME") && !!channelAxis && extentOf(lens, channelAxis) > 1;
  const pick = useChannelPick(lens, props.scene, props.staged, multichannel);
  const { submit: submitChannels } = useDialogSubmit(
    async (rows: readonly ChannelRow[], mode: ProjectionMode) => {
      for (const row of rows) {
        const look = lookOf(row, pick.rows.indexOf(row));
        const input = {
          scene: props.scene,
          lens: await channelLensOf(registry, lens, row.index),
          colormap: (look.colormap ?? undefined) as ColorMap | undefined,
          blending: (look.blending ?? undefined) as Blending | undefined,
          climMin: look.climMin ?? undefined,
          climMax: look.climMax ?? undefined,
          gamma: look.gamma ?? undefined,
        };
        if (kind === "VOLUME") {
          await createVolume({ variables: { input: { ...input, mode } }, ...intoScene(props.scene) });
        } else {
          await createIntensity({ variables: { input }, ...intoScene(props.scene) });
        }
      }
    },
    DIALOG_OPTIONS,
  );

  const { defaults } = suggestion;
  const form = useForm({
    defaultValues: {
      mode: ProjectionMode.Mip as string,
      harmonic: String(defaults.phasor?.harmonic ?? 1),
      phasorMode: (defaults.phasor?.mode ?? PhasorColorMode.Phase) as string,
    },
  });
  const harmonic = Number.parseInt(form.watch("harmonic"), 10) || 1;

  // The phasor's own context — bin count, axis type, calibration — is per
  // (axis, harmonic) and lives on the lens; it is fetched here and not by the
  // picker, which would otherwise walk it for every reachable lens.
  const { data: phasorData } = useGetLensPhasorQuery({
    variables: { id: option.lens.id, axis: defaults.phasor?.phasorAxis, harmonic },
    skip: kind !== "PHASOR" || !defaults.phasor,
  });
  const phasorContext =
    phasorData?.lens.__typename === "ArrayLens" ? phasorData.lens.phasor : undefined;

  const onSubmit = form.handleSubmit(async (data) => {
    if (multichannel) {
      const rows = pick.rows.filter((row) => !row.inScene && pick.picked.has(row.index));
      if (rows.length) await submitChannels(rows, data.mode as ProjectionMode);
      return;
    }
    let lenses: LensLayerLenses;
    try {
      lenses = await resolveLensLayerLenses(registry, kind, lens, defaults);
    } catch (error) {
      lensFailed(error);
      return;
    }
    const request = lensLayerRequest({
      kind,
      scene: props.scene,
      lens: option.lens.id,
      lenses,
      defaults,
      choices: { mode: data.mode as ProjectionMode, harmonic, phasorMode: data.phasorMode as PhasorColorMode },
    });
    if (!request) return;
    switch (request.kind) {
      case "INTENSITY":
        return submitIntensity({ variables: request.variables, ...intoScene(props.scene) });
      case "RGB":
        return submitRgb({ variables: request.variables, ...intoScene(props.scene) });
      case "VOLUME":
        return submitVolume({ variables: request.variables, ...intoScene(props.scene) });
      case "LABEL":
        return submitLabel({ variables: request.variables, ...intoScene(props.scene) });
      case "VECTOR":
        return submitVector({ variables: request.variables, ...intoScene(props.scene) });
      case "PHASOR":
        return submitPhasor({ variables: request.variables, ...intoScene(props.scene) });
    }
  });

  const styling = defaults.intensity;
  const showsStyling = kind === "INTENSITY" || kind === "VOLUME";

  return (
    <Form {...form}>
      <DialogForm onSubmit={onSubmit}>
        <DialogBody>
        <InferredKind
          kinds={suggestion.kinds}
          info={LAYER_KIND_INFO}
          value={kind}
          onChange={(next) => {
            setTouched(true);
            setKind(next);
          }}
          evidence={chosen?.evidence ?? []}
          notes={notes}
          blocked={blocked}
          loading={props.lineageLoading && !suggestion.resolved}
        />

        {multichannel && <ChannelChecklist pick={pick} />}

        {showsStyling && styling && !multichannel && (
          <div className="text-xs text-muted-foreground">
            Channel {styling.intensityIndex} through {styling.colormap.toLowerCase()},{" "}
            {styling.blending.toLowerCase()} blending
            {styling.inheritedFrom ? ` — the look of ${styling.inheritedFrom}` : ""}.
            Adjust it on the layer card once it is drawn.
          </div>
        )}

        {kind === "VOLUME" && (
          <ChoicesField
            name="mode"
            label="Projection mode"
            description="How the volume is projected through its z-axis"
            options={[
              { value: ProjectionMode.Mip, label: "Maximum intensity (MIP)" },
              { value: ProjectionMode.AttenuatedMip, label: "Attenuated MIP" },
              { value: ProjectionMode.Volume, label: "Alpha volume" },
              { value: ProjectionMode.Isosurface, label: "Isosurface" },
            ]}
          />
        )}

        {kind === "PHASOR" && defaults.phasor && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <ChoicesField
                name="harmonic"
                label="Harmonic"
                description="Which harmonic of the transform to take"
                options={[
                  { value: "1", label: "First" },
                  { value: "2", label: "Second" },
                  { value: "3", label: "Third" },
                ]}
              />
              <ChoicesField
                name="phasorMode"
                label="Colour by"
                description="Which phasor quantity each pixel's hue follows"
                options={PHASOR_MODES}
              />
            </div>
            <div className="text-xs text-muted-foreground">
              {phasorContext
                ? `${phasorContext.bins} bins along ${phasorContext.axis} (${phasorContext.axisType.toLowerCase()})${phasorContext.calibration ? ", calibrated" : ", uncalibrated"}`
                : `Along its ${defaults.phasor.phasorAxis} axis`}
            </div>
          </div>
        )}

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit" disabled={multichannel && !pick.rows.some((row) => !row.inScene && pick.picked.has(row.index))}>
            {multichannel ? `Add ${pick.rows.filter((row) => !row.inScene && pick.picked.has(row.index)).length} layers` : "Add layer"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/** A windowed lens of a non-array container, as the picker offers it. */
type WindowLens = LayerLensFragment;

/** The key a container's windowed lenses are filed under: kind and id. */
const windowLensKey = (typename: LensTypename, containerId: string) =>
  `${typename}:${containerId}`;

const WHOLE = "__whole__";

/**
 * Which SELECTION of a container the layer draws: the whole of it, or one of
 * the windowed lenses someone cut out of it. Nothing at all when the container
 * has never been cut — then there is no choice to make.
 */
const LensChoice = (props: {
  typename: LensTypename;
  lenses: readonly WindowLens[];
  value: string | null;
  onChange: (lens: string | null) => void;
}) => {
  if (props.lenses.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium">Selection</span>
      <Select
        value={props.value ?? WHOLE}
        onValueChange={(value) => props.onChange(value === WHOLE ? null : value)}
      >
        <SelectTrigger className="h-8">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={WHOLE}>{LENS_KINDS[props.typename].whole}</SelectItem>
          {props.lenses.map((lens) => {
            const { title, selection } = describeLens(lens);
            return (
              <SelectItem key={lens.id} value={lens.id}>
                {lens.name?.trim() && selection ? `${title} — ${selection}` : title}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
};

/** The preselected lens, when it is one this container actually offers. */
const initialLensOf = (lenses: readonly WindowLens[], preselect?: string) =>
  lenses.some((lens) => lens.id === preselect) ? (preselect ?? null) : null;

/**
 * Step 2b: a TableDataset becomes a point or track layer. The coordinate, time
 * and track-id columns are not chosen here: the server derives them from the
 * dataset's declared column schema. Only the styling columns — which have no
 * declared role to derive from — are picked.
 */
const TableLayerForm = (props: {
  scene: string;
  entry: TableEntry;
  graph: DerivationGraph;
  lenses: readonly WindowLens[];
  preselect?: string;
  onBack: () => void;
}) => {
  const columns = props.entry.table.columns;
  const [lens, setLens] = useState(() => initialLensOf(props.lenses, props.preselect));
  const [kind, setKind] = useState<TableKind>(props.entry.kinds[0]);

  const containerLens = useContainerLens();
  const lensFailed = useLensFailed();
  const [createPoint] = useCreatePointLayerMutation();
  const [createTrack] = useCreateTrackLayerMutation();
  const submitPoint = useGraphQLDialog(createPoint, DIALOG_OPTIONS);
  const submitTrack = useGraphQLDialog(createTrack, DIALOG_OPTIONS);

  const defaults = useMemo(
    () => ({
      colorColumn: columns.find((c) => c.role === ColumnRole.Color)?.name ?? "",
      sizeColumn: "",
      pointSize: undefined as number | undefined,
      lineWidth: undefined as number | undefined,
    }),
    [columns],
  );

  const form = useForm({ defaultValues: defaults });

  // The ramp follows the colour column's role: a measure gets a continuous
  // colormap, a category keeps the server's qualitative default.
  const colorColumn = form.watch("colorColumn");
  const suggestion = useMemo(
    () =>
      suggestTableKinds(
        props.graph,
        props.entry.table,
        columns.find((column) => column.name === colorColumn)?.role ?? null,
      ),
    [props.graph, props.entry.table, columns, colorColumn],
  );
  const colormap = suggestion.defaults.colormap as ColorMap | undefined;

  const columnOptions = [
    { value: "", label: "None" },
    ...columns.map((c) => ({
      value: c.name,
      label:
        c.role === ColumnRole.Attribute
          ? c.name
          : `${c.name} (${c.role.toLowerCase()})`,
    })),
  ];

  const onSubmit = form.handleSubmit(async (data) => {
    // "" means an unmapped optional column; the input omits it entirely.
    const orUndefined = (v: string) => v || undefined;
    const table = props.entry.table;
    let lensId: string;
    try {
      lensId = await containerLens(lens, table.fullLens?.id, { tableDataset: table.id });
    } catch (error) {
      lensFailed(error);
      return;
    }
    const base = { scene: props.scene, lens: lensId };
    if (kind === "POINT") {
      // A colouring is one entry of the layer's picker, switched on: the same
      // picker a label or a mesh layer publishes, here over the layer's own
      // table (its rows ARE the points, so there is no join to walk).
      const colorColumn = orUndefined(data.colorColumn);
      return submitPoint({
        variables: {
          input: {
            ...base,
            sizeColumn: orUndefined(data.sizeColumn),
            ...(colorColumn
              ? {
                  colorBys: [
                    {
                      kind: ColorSourceKind.Column,
                      table: table.id,
                      column: colorColumn,
                      joinPath: [],
                      colormap,
                    },
                  ],
                  activeColorBy: 0,
                }
              : {}),
            colormap,
            pointSize: data.pointSize ?? undefined,
          },
        },
        ...intoScene(props.scene),
      });
    }
    return submitTrack({
      variables: {
        input: {
          ...base,
          colorByColumn: orUndefined(data.colorColumn),
          colormap,
          lineWidth: data.lineWidth ?? undefined,
        },
      },
      ...intoScene(props.scene),
    });
  });

  return (
    <Form {...form}>
      <DialogForm onSubmit={onSubmit}>
        <DialogBody>
        <LensChoice typename="TableLens" lenses={props.lenses} value={lens} onChange={setLens} />
        <InferredKind
          kinds={props.entry.kinds}
          info={TABLE_KIND_INFO}
          value={kind}
          onChange={setKind}
          evidence={suggestion.evidence}
        />

        <div className="grid grid-cols-2 gap-2">
          {kind === "POINT" ? (
            <>
              <ChoicesField
                name="colorColumn"
                label="Color column"
                options={columnOptions}
              />
              <ChoicesField
                name="sizeColumn"
                label="Size column"
                options={columnOptions}
              />
              <FloatField
                name="pointSize"
                label="Point size"
                description="Leave empty for the default"
              />
            </>
          ) : (
            <>
              <ChoicesField
                name="colorColumn"
                label="Color by column"
                options={columnOptions}
              />
              <FloatField
                name="lineWidth"
                label="Line width"
                description="Leave empty for the default"
              />
            </>
          )}
        </div>

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit">Add layer</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * Step 2c: a MeshCollection becomes a mesh layer. Its own coordinate system is
 * the layer's space — the picker only offered it because that space already has
 * a path to the world — so there is nothing spatial left to ask.
 *
 * Only the two knobs that change what you see on the first frame are here;
 * material color and color-by stay on the layer card, where the meshes are
 * visible while they are tuned.
 */
const MeshLayerForm = (props: {
  scene: string;
  entry: MeshEntry;
  lenses: readonly WindowLens[];
  preselect?: string;
  onBack: () => void;
}) => {
  const [lens, setLens] = useState(() => initialLensOf(props.lenses, props.preselect));
  const containerLens = useContainerLens();
  const lensFailed = useLensFailed();
  const [createMesh] = useCreateMeshLayerMutation();
  const submitMesh = useGraphQLDialog(createMesh, DIALOG_OPTIONS);

  const form = useForm({
    defaultValues: {
      wireframe: false,
      opacity: undefined as number | undefined,
    },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    const mesh = props.entry.mesh;
    let lensId: string;
    try {
      lensId = await containerLens(lens, mesh.fullLens?.id, { meshCollection: mesh.id });
    } catch (error) {
      lensFailed(error);
      return;
    }
    return submitMesh({
      variables: {
        input: {
          scene: props.scene,
          lens: lensId,
          wireframe: data.wireframe,
          opacity: data.opacity ?? undefined,
        },
      },
      ...intoScene(props.scene),
    });
  });

  return (
    <Form {...form}>
      <DialogForm onSubmit={onSubmit}>
        <DialogBody>
        <LensChoice typename="MeshLens" lenses={props.lenses} value={lens} onChange={setLens} />
        <div className="grid grid-cols-2 gap-2">
          <SwitchField
            name="wireframe"
            label="Wireframe"
            description="Draw the edges instead of the surfaces"
          />
          <FloatField
            name="opacity"
            label="Opacity"
            description="Leave empty for the default"
          />
        </div>

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit">Add layer</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * Step 2c-ter: a Fixture becomes a fixture layer. Like a mesh collection,
 * its own space is the layer's and the picker offered it because that space
 * reaches the world. The file's own materials are the default; a colour
 * override and the wireframe stay on the layer card, where the model is in
 * view while they are chosen.
 */
const FixtureLayerForm = (props: {
  scene: string;
  entry: FixtureEntry;
  lenses: readonly WindowLens[];
  preselect?: string;
  onBack: () => void;
}) => {
  const [lens, setLens] = useState(() => initialLensOf(props.lenses, props.preselect));
  const containerLens = useContainerLens();
  const lensFailed = useLensFailed();
  const [createModel] = useCreateFixtureLayerMutation();
  const submitModel = useGraphQLDialog(createModel, DIALOG_OPTIONS);

  const form = useForm({
    defaultValues: {
      opacity: undefined as number | undefined,
    },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    const model = props.entry.model;
    let lensId: string;
    try {
      lensId = await containerLens(lens, model.fullLens?.id, { fixture: model.id });
    } catch (error) {
      lensFailed(error);
      return;
    }
    return submitModel({
      variables: {
        input: {
          scene: props.scene,
          lens: lensId,
          opacity: data.opacity ?? undefined,
        },
      },
      ...intoScene(props.scene),
    });
  });

  return (
    <Form {...form}>
      <DialogForm onSubmit={onSubmit}>
        <DialogBody>
        <LensChoice typename="FixtureLens" lenses={props.lenses} value={lens} onChange={setLens} />
        <FloatField
          name="opacity"
          label="Opacity"
          description="Below 1 the model is see-through and stops hiding the volume behind it. Leave empty for opaque"
        />

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit">Add layer</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * Step 2c-bis: a NetworkCollection becomes a network layer.
 *
 * The same shape as the mesh form and the same placement rule: the collection's
 * own coordinate system is the layer's space, so it must already have a path to
 * the scene's world — which is exactly what the picker listed it from.
 *
 * Only the two settings worth deciding up front are offered. Width, direction,
 * detail and the level cap all live on the card, where you can see what they do
 * to the picture; `lineWidth` in particular is in SCENE units and is very hard
 * to guess before anything is drawn.
 */
const NetworkLayerForm = (props: {
  scene: string;
  entry: NetworkEntry;
  lenses: readonly WindowLens[];
  preselect?: string;
  onBack: () => void;
}) => {
  const [lens, setLens] = useState(() => initialLensOf(props.lenses, props.preselect));
  const containerLens = useContainerLens();
  const lensFailed = useLensFailed();
  const [createNetwork] = useCreateNetworkLayerMutation();
  const submitNetwork = useGraphQLDialog(createNetwork, DIALOG_OPTIONS);

  const form = useForm({
    defaultValues: {
      showNodes: false,
      opacity: undefined as number | undefined,
    },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    const network = props.entry.network;
    let lensId: string;
    try {
      lensId = await containerLens(lens, network.fullLens?.id, {
        networkCollection: network.id,
      });
    } catch (error) {
      lensFailed(error);
      return;
    }
    return submitNetwork({
      variables: {
        input: {
          scene: props.scene,
          lens: lensId,
          showNodes: data.showNodes,
          opacity: data.opacity ?? undefined,
        },
      },
      ...intoScene(props.scene),
    });
  });

  return (
    <Form {...form}>
      <DialogForm onSubmit={onSubmit}>
        <DialogBody>
        <LensChoice typename="NetworkLens" lenses={props.lenses} value={lens} onChange={setLens} />
        <div className="grid grid-cols-2 gap-2">
          <SwitchField
            name="showNodes"
            label="Show nodes"
            description="Draw a glyph at each node as well as the segments"
          />
          <FloatField
            name="opacity"
            label="Opacity"
            description="Leave empty for the default"
          />
        </div>

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit">Add layer</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * Step 2d: an AnnotationCollection becomes an annotation layer.
 *
 * This is the path for adopting an EXISTING collection into a scene. Drawing a
 * new ROI in the viewport does not come through here: `createAnnotation` with a
 * scene mints the collection, its registration and the layer server-side (see
 * `interactions/useCreateSceneAnnotation.ts`).
 */
const AnnotationLayerForm = (props: {
  scene: string;
  entry: AnnotationEntry;
  lenses: readonly WindowLens[];
  preselect?: string;
  onBack: () => void;
}) => {
  const [lens, setLens] = useState(() => initialLensOf(props.lenses, props.preselect));
  const containerLens = useContainerLens();
  const lensFailed = useLensFailed();
  const [createAnnotationLayer] = useCreateAnnotationLayerMutation();
  const submit = useGraphQLDialog(createAnnotationLayer, DIALOG_OPTIONS);

  const form = useForm({
    defaultValues: { opacity: undefined as number | undefined },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    const collection = props.entry.collection;
    let lensId: string;
    try {
      lensId = await containerLens(lens, collection.fullLens?.id, {
        annotationCollection: collection.id,
      });
    } catch (error) {
      lensFailed(error);
      return;
    }
    return submit({
      variables: {
        input: {
          scene: props.scene,
          lens: lensId,
          opacity: data.opacity ?? undefined,
        },
      },
      ...intoScene(props.scene),
    });
  });

  return (
    <Form {...form}>
      <DialogForm onSubmit={onSubmit}>
        <DialogBody>
        <LensChoice
          typename="AnnotationLens"
          lenses={props.lenses}
          value={lens}
          onChange={setLens}
        />
        <FloatField
          name="opacity"
          label="Opacity"
          description="Leave empty for the default"
        />

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit">Add layer</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

const stepDescription = (source: Source): string => {
  switch (source.kind) {
    case "lens":
      return `How "${source.dataset.name}" will be shown — ${source.option.label}.`;
    case "table":
      return `How the rows of "${source.entry.name}" will be drawn.`;
    case "mesh":
      return `Add ${source.entry.name} to this scene.`;
    case "network":
      return `Draw the nodes and edges of ${source.entry.name} in this scene.`;
    case "annotation":
      return `Draw the shapes of "${source.entry.name}" in this scene.`;
    case "model":
      return `Place ${source.entry.name} in this scene.`;
  }
};

export type AddLayerProps = {
  scene: string;
  /** A lens to go straight to: dropped on the scene, it skips the picker. */
  lens?: string;
};

const AddLayerFormInner = (props: AddLayerProps) => {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source | null>(null);

  // The scene: its world, the server's own placeability answer (the set
  // `placeableIn` answers with, so the picker and the create mutations cannot
  // disagree about what is offerable), and what is already staged.
  const { data, loading } = useAddLayerReachableQuery({
    variables: { scene: props.scene },
  });
  const world = data?.scene.worldCoordinateSystem;

  // The world's component — every space it relates to, every edge between
  // them, who lives where — from which the picker walks the CHILDREN down
  // from the world: the grids registered into it, the derived datasets, crops
  // and levels landing in those, and so on. The structure every row and every
  // ranking is read off.
  const { data: componentData, loading: componentLoading } = useAddLayerWorldGraphQuery({
    variables: { world: world?.id ?? "", maxDepth: 6 },
    skip: !world,
  });
  const placeable = useMemo(
    () => new Set(world?.placedSystems.map((space) => space.id) ?? []),
    [world],
  );
  // The parents of what the world holds: the component stops at the world, so
  // their spaces are asked for on their own, the placeable ones only.
  const parentIds = useMemo(
    () =>
      componentData
        ? parentSpaceIds(graphFromComponent(componentData.coordinateGraph)).filter((id) => placeable.has(id))
        : [],
    [componentData, placeable],
  );
  const { data: parentData } = useAddLayerParentSpacesQuery({
    variables: { ids: parentIds },
    skip: parentIds.length === 0,
  });
  const graph = useMemo(
    () =>
      componentData
        ? graphFromComponent(componentData.coordinateGraph, parentData?.coordinateSystems ?? [])
        : undefined,
    [componentData, parentData],
  );

  // Which of those lenses the server would draw, and which of them are labels.
  // Asked of the SPACE, not the scene: every scene over one world offers the
  // same candidates, so a scene-shaped argument would ask for more than the
  // answer depends on.
  const { data: capabilityData } = useAddLayerLensCapabilitiesQuery({
    variables: { space: world?.id ?? "" },
    skip: !world,
  });

  const capabilities: Capabilities = useMemo(
    () => capabilitiesFrom(capabilityData),
    [capabilityData],
  );

  const staged = useMemo(
    () => stagedFromLayers(data?.scene.layers ?? []),
    [data?.scene.layers],
  );

  // The windowed lenses of the tables, meshes, networks and annotation
  // collections reachable from this world, filed by container: what each of
  // those rows offers beside "the whole thing". A table's point and track
  // lenses are the same lenses asked twice, so they are merged by id.
  const { data: windowData } = useAddLayerWindowLensesQuery({
    variables: { space: world?.id ?? "" },
    skip: !world,
  });
  const windowLenses = useMemo(() => {
    const byContainer = new Map<string, WindowLens[]>();
    const seen = new Set<string>();
    for (const lens of [
      ...(windowData?.points ?? []),
      ...(windowData?.tracks ?? []),
      ...(windowData?.meshes ?? []),
      ...(windowData?.networks ?? []),
      ...(windowData?.annotations ?? []),
      ...(windowData?.models ?? []),
    ]) {
      if (seen.has(lens.id)) continue;
      seen.add(lens.id);
      const key = windowLensKey(lens.__typename, describeLens(lens).container.id);
      byContainer.set(key, [...(byContainer.get(key) ?? []), lens]);
    }
    return byContainer;
  }, [windowData]);
  const lensesOf = (typename: LensTypename, containerId: string) =>
    windowLenses.get(windowLensKey(typename, containerId)) ?? [];

  const sections = useMemo(
    () =>
      world && graph
        ? buildSections({
            world: { id: world.id, name: world.name },
            graph,
            placeable,
            capabilities,
            search,
            staged,
          })
        : [],
    [world, graph, placeable, staged, capabilities, search],
  );

  // Once a lens is chosen, its full provenance component: the ancestors the
  // reachable set could not see, and everything below. Merged into the
  // one-hop graph, so the same rules simply run again over more.
  //
  // Re-read against the CURRENT capabilities: the row is a snapshot, and a
  // lens clicked before the server answered has no render axes on it.
  const picked = source?.kind === "lens" ? source.option.lens : null;
  const lens = useMemo(
    () => (picked ? lensCandidateOf(picked, capabilities) : null),
    [picked, capabilities],
  );
  const rootSpace = lens?.dataset.intrinsicSystem?.id ?? lens?.lensSpace?.id;
  // Only when the world's graph loses the lens' parent chain: the walk runs
  // both ways from the lens, and under a source with many products it is
  // seconds of server time that would change nothing.
  const needsLineage = source?.kind === "lens" && !source.option.suggestion.resolved;
  const { data: lineageData, loading: lineageLoading } = useAddLayerLineageQuery({
    variables: { coordinateSystem: rootSpace ?? "", maxDepth: 4 },
    skip: !rootSpace || !needsLineage,
  });
  const merged = useMemo(() => {
    if (!graph) return undefined;
    return lineageData
      ? mergeGraphs(graph, graphFromLineage(lineageData.lineageGraph))
      : graph;
  }, [graph, lineageData]);
  const lensSuggestion = useMemo(
    () =>
      lens && merged
        ? suggestLensKinds(merged, lens, capabilities, staged)
        : null,
    [lens, merged, capabilities, staged],
  );

  // A lens handed in (dropped on the scene) is found among what the picker
  // would list and chosen for the person, once: an array lens is one of its
  // dataset's options, a windowed lens is its container's row with that lens
  // selected. A lens the world cannot reach is simply not found, and the picker
  // opens as it always does.
  const preselected = useRef(false);
  useEffect(() => {
    const wanted = props.lens;
    if (!wanted || preselected.current || source || !sections.length) return;
    const entries = sections.flatMap((section) => section.entries);
    const offers = (typename: LensTypename, containerId: string) =>
      (windowLenses.get(windowLensKey(typename, containerId)) ?? []).some(
        (lens) => lens.id === wanted,
      );
    for (const entry of entries) {
      let found: Source | null = null;
      if (entry.kind === "dataset") {
        const option = entry.lenses.find((candidate) => candidate.lens.id === wanted);
        if (option) found = { kind: "lens", dataset: entry, option };
      } else if (
        entry.kind === "table" &&
        (entry.table.fullLens?.id === wanted || offers("TableLens", entry.table.id))
      ) {
        found = { kind: "table", entry };
      } else if (
        entry.kind === "mesh" &&
        (entry.mesh.fullLens?.id === wanted || offers("MeshLens", entry.mesh.id))
      ) {
        found = { kind: "mesh", entry };
      } else if (
        entry.kind === "network" &&
        (entry.network.fullLens?.id === wanted || offers("NetworkLens", entry.network.id))
      ) {
        found = { kind: "network", entry };
      } else if (
        entry.kind === "annotation" &&
        (entry.collection.fullLens?.id === wanted ||
          offers("AnnotationLens", entry.collection.id))
      ) {
        found = { kind: "annotation", entry };
      } else if (
        entry.kind === "model" &&
        (entry.model.fullLens?.id === wanted || offers("FixtureLens", entry.model.id))
      ) {
        found = { kind: "model", entry };
      }
      if (found) {
        preselected.current = true;
        setSource(found);
        return;
      }
    }
  }, [props.lens, sections, windowLenses, source]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DialogHeader>
        <DialogTitle>Add layer</DialogTitle>
        <DialogDescription>
          {source
            ? stepDescription(source)
            : world
              ? `Everything "${data?.scene.name}" can reach from its world, "${world.name}".`
              : "Loading what this scene can reach…"}
        </DialogDescription>
      </DialogHeader>

      {source === null ? (
        <>
          <Input
            placeholder="Search datasets, meshes, measurements…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <DialogBody className="gap-4">
            {sections.map((section) => (
              <SectionView
                key={section.id}
                section={section}
                onSelect={setSource}
              />
            ))}
            {!loading && !componentLoading && !sections.length && (
              <div className="text-xs text-muted-foreground">
                {search
                  ? "Nothing reachable matches that"
                  : "Nothing can reach this scene's world yet — register something into it first"}
              </div>
            )}
          </DialogBody>
        </>
      ) : source.kind === "lens" ? (
        <LensLayerForm
          scene={props.scene}
          source={source}
          lens={lens ?? source.option.lens}
          suggestion={lensSuggestion ?? source.option.suggestion}
          lineageLoading={lineageLoading}
          staged={staged}
          onBack={() => setSource(null)}
        />
      ) : source.kind === "table" ? (
        <TableLayerForm
          scene={props.scene}
          entry={source.entry}
          graph={merged ?? graph!}
          lenses={lensesOf("TableLens", source.entry.table.id)}
          preselect={props.lens}
          onBack={() => setSource(null)}
        />
      ) : source.kind === "mesh" ? (
        <MeshLayerForm
          scene={props.scene}
          entry={source.entry}
          lenses={lensesOf("MeshLens", source.entry.mesh.id)}
          preselect={props.lens}
          onBack={() => setSource(null)}
        />
      ) : source.kind === "model" ? (
        <FixtureLayerForm
          scene={props.scene}
          entry={source.entry}
          lenses={lensesOf("FixtureLens", source.entry.model.id)}
          preselect={props.lens}
          onBack={() => setSource(null)}
        />
      ) : source.kind === "network" ? (
        <NetworkLayerForm
          scene={props.scene}
          entry={source.entry}
          lenses={lensesOf("NetworkLens", source.entry.network.id)}
          preselect={props.lens}
          onBack={() => setSource(null)}
        />
      ) : (
        <AnnotationLayerForm
          scene={props.scene}
          entry={source.entry}
          lenses={lensesOf("AnnotationLens", source.entry.collection.id)}
          preselect={props.lens}
          onBack={() => setSource(null)}
        />
      )}
    </div>
  );
};

// The mikro guard must wrap from the outside: the inner component's queries
// fire on mount, before any JSX-level guard could stop them (CLAUDE.md §1).
export const AddLayerForm = (props: AddLayerProps) => (
  <MikroGuard>
    <AddLayerFormInner {...props} />
  </MikroGuard>
);
