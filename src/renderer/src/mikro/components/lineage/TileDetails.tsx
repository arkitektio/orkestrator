import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { structureTabTarget } from "@/core/smart/tabTargets";
import { useTabActions } from "@/core/tabs/TabsProvider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { LineageNodeKind, Origin, useGetListArrayDatasetQuery } from "@/mikro/api/graphql";
import { WithMikroMediaUrl } from "@/mikro/datalayer/mikroAccess";
import { Columns2, GitBranch, LucideIcon, PanelLeftOpen } from "lucide-react";
import React from "react";
import { IDENTIFIER_BY_KIND, LineageNodeData } from "./lineageGraph";
import { STEP_TYPES, type LineageStep } from "./lineageSteps";
import { type Bundle } from "./lineageBundles";

/**
 * What a selected tile unfolds below its lenses: who and what made it, then
 * what can be done with it. Part of the tile, so the layout makes room for it
 * rather than anything floating over the picture.
 *
 * Every row is one line at a fixed height, so the layout knows how tall the
 * unfolded tile is before it draws (`detailsHeight`).
 */
export const DETAILS_ROW_HEIGHT = 20;
export const DETAILS_ACTIONS_HEIGHT = 36;
export const DETAILS_PADDING = 8;

type Row = { key: string; label: string; value: React.ReactNode };

const judgedOf = (node: LineageNodeData) => {
  const judged = node.origin === Origin.Judged;
  // A collection's shapes may each be someone else's: its own creator judged none of them by making it.
  const drawing = judged && node.kind === LineageNodeKind.AnnotationCollection;
  return { judged, drawing };
};

/** The facts a tile unfolds, in order; `detailsHeight` counts the same list. */
const rowsOf = (node: LineageNodeData): Row[] => {
  const { judged, drawing } = judgedOf(node);
  const rows: Row[] = [];
  if (node.app)
    rows.push({
      key: "app",
      label: "Made with",
      value: (
        <span className="truncate font-mono">
          {node.app.identifier ?? node.app.clientId}
          {node.app.version && <span className="text-muted-foreground"> {node.app.version}</span>}
        </span>
      ),
    });
  if (node.creator)
    rows.push({
      key: "creator",
      label: judged && !drawing ? "Judged by" : "Made for",
      value: <StructureDisplay identifier="@lok/user" id={node.creator} variant="inline" small fallback={<span>{node.creator}</span>} />,
    });
  if (node.taskId)
    rows.push({
      key: "task",
      label: "Made by",
      value: (
        <StructureDisplay
          identifier="@rekuest/task"
          id={node.taskId}
          variant="inline"
          small
          fallback={<span className="text-muted-foreground">Task {node.taskId}</span>}
        />
      ),
    });
  if (drawing || (!judged && node.restsOnJudged))
    rows.push({
      key: "judged",
      label: "Judged",
      value: (
        <span className="truncate text-muted-foreground">
          {drawing ? "holds shapes a person drew" : "made from something a person judged"}
        </span>
      ),
    });
  return rows;
};

/** How much taller a tile is unfolded. */
export const detailsHeight = (node: LineageNodeData) =>
  rowsOf(node).length * DETAILS_ROW_HEIGHT + DETAILS_ACTIONS_HEIGHT + DETAILS_PADDING;

const IconAction = ({ label, icon: Icon, onClick }: { label: string; icon: LucideIcon; onClick: () => void }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      >
        <Icon className="h-3.5 w-3.5" />
      </button>
    </TooltipTrigger>
    <TooltipContent className="border bg-popover text-popover-foreground">{label}</TooltipContent>
  </Tooltip>
);

export const TileDetails = ({
  node,
  objectButton,
  onRecenter,
}: {
  node: LineageNodeData;
  /** Every local action and task that applies, where the kind has a smart object. */
  objectButton: React.ReactNode;
  /** Make it the root of the picture; none for the root itself. */
  onRecenter?: () => void;
}) => {
  const { open, openBeside } = useTabActions();
  const identifier = IDENTIFIER_BY_KIND[node.kind];
  const target = identifier ? structureTabTarget({ identifier, id: node.id, label: node.name || undefined }) : null;
  const rows = rowsOf(node);

  return (
    <div
      data-testid="lineage-tile-details"
      // Clicks in here are not clicks on the tile: they neither fold nor unfold it.
      onClick={(event) => event.stopPropagation()}
      className="nodrag nopan cursor-default border-t px-3"
      style={{ paddingTop: DETAILS_PADDING / 2, paddingBottom: DETAILS_PADDING / 2 }}
    >
      {rows.map((row) => (
        <div key={row.key} className="flex min-w-0 items-center gap-2 text-[11px]" style={{ height: DETAILS_ROW_HEIGHT }}>
          <span className="w-16 shrink-0 text-[9px] uppercase tracking-wide text-muted-foreground">{row.label}</span>
          <span className="flex min-w-0 flex-1 items-center truncate">{row.value}</span>
        </div>
      ))}
      <div className="flex items-center gap-1.5" style={{ height: DETAILS_ACTIONS_HEIGHT }}>
        {objectButton}
        <div className="flex-1" />
        {target && (
          <>
            <IconAction label="Open in new tab" icon={PanelLeftOpen} onClick={() => open(target.to, { label: target.label, evict: true })} />
            <IconAction label="Open to the side" icon={Columns2} onClick={() => openBeside(target.to, { label: target.label, evict: true })} />
          </>
        )}
        {onRecenter && <IconAction label="Lineage from here" icon={GitBranch} onClick={onRecenter} />}
      </div>
    </div>
  );
};

/**
 * Over an unfolded array dataset's schematic: the newest picture of the scene
 * it opens in, where it has one. The schematic stays underneath, so a dataset
 * without a picture (most) unfolds to what it showed folded.
 *
 * One query, for the one tile unfolded. A picture on every tile waits on the
 * lineage answer carrying it (SERVER_SIDE_SUGGESTIONS.md).
 */
export const ScenePicture = ({ id, height }: { id: string; height: number }) => {
  const { data } = useGetListArrayDatasetQuery({ variables: { id } });
  const dataset = data?.arrayDataset;
  const snapshot = dataset?.latestSnapshot;
  if (!snapshot) return null;
  return (
    <WithMikroMediaUrl media={snapshot.store}>
      {(url) => (
        <div className="absolute inset-x-0 top-0 overflow-hidden bg-black" style={{ height }}>
          <img src={url} alt={`Scene ${dataset?.defaultScene?.name ?? ""}`} className="h-full w-full object-cover" />
          {dataset?.defaultScene?.name && (
            <span className="absolute bottom-1 left-1.5 max-w-[90%] truncate rounded bg-black/60 px-1 text-[9px] text-white">
              {dataset.defaultScene.name}
            </span>
          )}
        </div>
      )}
    </WithMikroMediaUrl>
  );
};

/** A step in full: from what to what, what kind of derivation, what else was recorded. */
const StepFacts = ({ nameOf, lensOf, step }: StepDetailsProps & { step: LineageStep }) => {
  const lenses = step.edges.flatMap((edge) => (edge.sourceLens ? (lensOf(step.source, edge.sourceLens) ?? []) : []));
  const shapes = [...new Set(step.edges.flatMap((edge) => edge.annotationId ?? []))];
  const facts: [string, React.ReactNode][] = [
    ["From", [nameOf(step.source), ...lenses].join(" · ")],
    ["To", nameOf(step.target)],
  ];
  if (step.role) facts.push(["Role", step.role]);
  if (step.app) facts.push(["Made with", <span className="font-mono">{step.app}</span>]);
  if (shapes.length > 0)
    facts.push([
      "Along",
      shapes.map((id) => (
        <StructureDisplay key={id} identifier="@mikro/annotation" id={id} variant="inline" link fallback={<span>a shape</span>} />
      )),
    ]);
  return (
    <>
      <p className="text-[11px] text-muted-foreground">
        {STEP_TYPES[step.type].means}
        {step.judged && step.type !== "judged" && step.type !== "judged-on" && " A person made this step."}
        {step.unmappable && " Nothing can be placed through it."}
      </p>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-[11px]">
        {facts.map(([label, value]) => (
          <React.Fragment key={label}>
            <span className="text-[9px] uppercase tracking-wide text-muted-foreground">{label}</span>
            <span className="min-w-0 truncate">{value}</span>
          </React.Fragment>
        ))}
      </div>
    </>
  );
};

type StepDetailsProps = {
  nameOf: (key: string) => string;
  /** A lens' label, where it is not the whole of its node. */
  lensOf: (key: string, lens: string) => string | undefined;
};

/**
 * What a selected line unfolds under its word: one step in full, or a
 * bundle's lines one by one (each opens on its own), and the task that did it.
 */
export const StepDetails = ({
  bundle,
  taskId,
  fn,
  onSelect,
  ...names
}: StepDetailsProps & { bundle: Bundle; taskId?: string | null; fn?: string | null; onSelect: (id: string) => void }) => {
  const step = bundle.steps.length === 1 ? bundle.steps[0] : null;
  return (
    <div
      data-testid="lineage-step-details"
      onClick={(event) => event.stopPropagation()}
      className="nodrag nopan pointer-events-auto flex w-72 cursor-default flex-col gap-2 rounded-md border bg-popover p-2.5 text-left text-popover-foreground shadow-md"
    >
      {step ? (
        <StepFacts {...names} step={step} />
      ) : (
        <ul className="-mx-1 flex max-h-48 flex-col overflow-y-auto">
          {bundle.steps.map((line) => (
            <li key={line.id}>
              <button
                type="button"
                onClick={() => onSelect(line.id)}
                className="flex w-full flex-col rounded px-1 py-0.5 text-left text-[11px] hover:bg-accent"
              >
                <span className="w-full truncate">
                  {names.nameOf(line.source)} → {names.nameOf(line.target)}
                </span>
                <span className="w-full truncate text-[10px] text-muted-foreground">
                  {[line.label, line.role, line.actionName, line.app].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {taskId && (
        <StructureDisplay
          identifier="@rekuest/task"
          id={taskId}
          variant="card"
          link
          fallback={
            <span className={cn("text-[11px] text-muted-foreground")}>
              {fn ?? "Task"} {taskId}
            </span>
          }
        />
      )}
    </div>
  );
};
