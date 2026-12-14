import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { DialogBody, DialogDescription, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { cn } from "@/core/util/utils";
import {
  ColorSourceKind,
  ColumnRole,
  CreateAnnotationLayerDocument,
  CreateFixtureLayerDocument,
  CreateMeshLayerDocument,
  CreateNetworkLayerDocument,
  CreatePointLayerDocument,
  CreateTrackLayerDocument,
  type ColorMap,
} from "@/mikro/api/graphql";
import { useMikro } from "@/mikro/api/funcs";
import { useLensRegistry } from "@/mikro/lib/lenses/useLensRegistry";
import { createdLayer, intoScene } from "@/mikro/lib/scene/sceneLayerCache";
import { Loader2, Sparkles } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { buildSections, type Capabilities, type Entry } from "./addLayer/candidates";
import { suggestTableKinds, type StagedScene } from "./addLayer/engine";
import { LineagePicker } from "./addLayer/LineagePicker";
import { showAsOf, type ShowAsChoice } from "./addLayer/showAs";
import type { DerivationGraph } from "./addLayer/spaceGraph";
import { createPlannedLayer, lensRequestFor } from "./addLayer/stageLens";
import { useAddLayerWorld } from "./addLayer/useAddLayerWorld";

type World = { graph: DerivationGraph; capabilities: Capabilities; staged: StagedScene };

/** Three dots, as many filled as the choice is rated: how well it fits, not a score. */
const Rating = ({ value }: { value: 1 | 2 | 3 }) => (
  <span className="flex shrink-0 gap-0.5" aria-label={`${value} of 3`}>
    {[1, 2, 3].map((dot) => (
      <span key={dot} className={cn("h-1.5 w-1.5 rounded-full", dot <= value ? "bg-primary" : "bg-muted-foreground/25")} />
    ))}
  </span>
);

const ChoiceRow = ({
  choice,
  busy,
  disabled,
  onPick,
}: {
  choice: ShowAsChoice;
  busy: boolean;
  disabled: boolean;
  onPick: () => void;
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onPick}
    className={cn(
      "grid gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-muted disabled:opacity-60",
      choice.suggested && "bg-primary/5",
    )}
  >
    <span className="flex items-center gap-2 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{choice.label}</span>
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
      ) : choice.suggested ? (
        <span className="flex shrink-0 items-center gap-1 text-[0.625rem] font-medium text-primary">
          <Sparkles className="h-3 w-3" /> Suggested
        </span>
      ) : (
        <Rating value={choice.rating} />
      )}
    </span>
    <span className="line-clamp-2 text-xs text-muted-foreground">{choice.hint}</span>
  </button>
);

/**
 * Adds what was made from (or into) the scene's data, picked off the lineage graph: a
 * click on a dataset asks how to show it, every way offered, the one its axes argue for
 * first ("Suggested") and the rest rated; a choice adds the layer at once, with the Add
 * layer engine's defaults. For any setting, the Add layer dialog.
 */
export const AddDerivedForm = (props: { scene: string }) => {
  const client = useMikro();
  const registry = useLensRegistry();
  const { data, loading, world, componentLoading, placeable, graph, capabilities, staged } = useAddLayerWorld(props.scene);
  const [busy, setBusy] = useState<string | null>(null);

  const entries = useMemo(
    () =>
      world && graph
        ? buildSections({ world: { id: world.id, name: world.name }, graph, placeable, capabilities, search: "", staged })
            .filter((section) => section.id === "parents" || section.id === "derived")
            .flatMap((section) => section.entries)
        : [],
    [world, graph, placeable, capabilities, staged],
  );

  const { submit: add } = useDialogSubmit(
    async (entry: Entry, choice: ShowAsChoice, loaded: World) => {
      const { target } = choice;
      if (target.type === "lens") {
        const plan = await lensRequestFor(client, registry, { scene: props.scene, ...loaded, option: target.option, kind: target.kind });
        if (plan.status !== "ready") throw new Error(`Nothing here would draw "${entry.name}" as ${choice.label}.`);
        return createPlannedLayer(client, plan.request);
      }
      const mutate = (document: unknown, input: Record<string, unknown>) =>
        client
          .mutate({ mutation: document, variables: { input: { scene: props.scene, ...input } }, ...intoScene(props.scene) } as Parameters<typeof client.mutate>[0])
          .then((created) => createdLayer(created.data)?.id);
      switch (entry.kind) {
        case "table": {
          const table = entry.table;
          const lens = table.fullLens?.id ?? (await registry.ensureWholeLens({ tableDataset: table.id }));
          // The colour column the table declares, and the ramp its role asks for, as the form fills them.
          const color = table.columns.find((column) => column.role === ColumnRole.Color);
          const colormap = suggestTableKinds(loaded.graph, table, color?.role ?? null).defaults.colormap as ColorMap | undefined;
          if (target.type === "table" && target.kind === "TRACK") {
            return mutate(CreateTrackLayerDocument, { lens, colorByColumn: color?.name, colormap });
          }
          return mutate(CreatePointLayerDocument, {
            lens,
            colormap,
            ...(color
              ? { colorBys: [{ kind: ColorSourceKind.Column, table: table.id, column: color.name, joinPath: [], colormap }], activeColorBy: 0 }
              : {}),
          });
        }
        case "mesh":
          return mutate(CreateMeshLayerDocument, {
            lens: entry.mesh.fullLens?.id ?? (await registry.ensureWholeLens({ meshCollection: entry.mesh.id })),
            wireframe: false,
          });
        case "network":
          return mutate(CreateNetworkLayerDocument, {
            lens: entry.network.fullLens?.id ?? (await registry.ensureWholeLens({ networkCollection: entry.network.id })),
            showNodes: false,
          });
        case "annotation":
          return mutate(CreateAnnotationLayerDocument, {
            lens: entry.collection.fullLens?.id ?? (await registry.ensureWholeLens({ annotationCollection: entry.collection.id })),
          });
        case "model":
          return mutate(CreateFixtureLayerDocument, {
            lens: entry.model.fullLens?.id ?? (await registry.ensureWholeLens({ fixture: entry.model.id })),
          });
        case "dataset":
          throw new Error(`Nothing here would draw "${entry.name}" that way.`);
      }
    },
    { errorTitle: "Couldn't add the layer" },
  );

  const renderShowAs = useCallback(
    (entry: Entry): ReactNode => {
      if (!graph) return null;
      const loaded = { graph, capabilities, staged };
      const { ways, parts } = showAsOf(entry);
      const pick = (choice: ShowAsChoice) => {
        setBusy(choice.key);
        void add(entry, choice, loaded).finally(() => setBusy(null));
      };
      const row = (choice: ShowAsChoice) => (
        <ChoiceRow key={choice.key} choice={choice} busy={busy === choice.key} disabled={busy !== null} onPick={() => pick(choice)} />
      );
      return (
        <div className="grid max-h-[22rem] gap-0.5 overflow-y-auto">
          <span className="px-2 pb-1 text-xs font-medium text-muted-foreground">Show “{entry.name}” as</span>
          {ways.map(row)}
          {parts.length > 0 && (
            <>
              <span className="px-2 pb-0.5 pt-2 text-xs font-medium text-muted-foreground">Or a part of it</span>
              {parts.map(row)}
            </>
          )}
        </div>
      );
    },
    [graph, capabilities, staged, busy, add],
  );

  const settled = !loading && !componentLoading && !!graph;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DialogHeader>
        <DialogTitle>Add derived</DialogTitle>
        <DialogDescription>
          {world
            ? `What "${data?.scene.name}" draws, what it was made from and what was made from it. Click one to show it.`
            : "Loading what this scene can reach…"}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {graph && entries.length > 0 ? (
          <LineagePicker graph={graph} staged={staged} entries={entries} renderShowAs={renderShowAs} />
        ) : settled ? (
          <div className="text-xs text-muted-foreground">
            Nothing was made from what this scene draws, and it was made from nothing else it could show.
          </div>
        ) : (
          <div className="flex h-72 items-center justify-center text-xs text-muted-foreground">
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Reading the lineage…
          </div>
        )}
      </DialogBody>
    </div>
  );
};
