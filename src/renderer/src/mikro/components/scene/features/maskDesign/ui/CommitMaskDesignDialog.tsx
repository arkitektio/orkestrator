import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import type { MikroClient } from "@/core/data/zarr/store/types";
import { useMikro } from "@/mikro/api/funcs";
import { createWindowReader } from "@/mikro/lib/zarr/windowReader";
import { commitMask, type CommitBase, type MaskCommitProgress, type MaskCommitResult } from "../commit/commitMask";
import type { MaskGrid } from "../grid/maskGrid";
import { baseDimsFor, readBaseChunk, type BaseSource } from "../session/baseMask";

/**
 * Commit a drawn mask — registered as `commitmaskdesign` in
 * `mikro/dialogRegistry.ts`. Dialogs render outside the scene scope, so the
 * staging card hands the session over as props (the chunks already COPIED:
 * the bake must not see a stroke made meanwhile) and takes the outcome back
 * through callbacks.
 */
export type CommitMaskDesignDialogProps = {
  sceneId: string;
  grid: MaskGrid;
  chunks: ReadonlyMap<string, Uint32Array>;
  /** Merges and deletions (`MaskEditor.idRemap`). */
  remap: ReadonlyMap<number, number>;
  imageDatasetId: string | null;
  /** Editing: the mask the session started from, read again in full by the commit. */
  base: BaseSource | null;
  sourceLabel: string;
  /** Creating: the objects drawn. Editing: the new objects among them. */
  objectCount: number;
  onBusy: (busy: boolean) => void;
  onCommitted: (result: MaskCommitResult) => void;
};

const progressLine = (progress: MaskCommitProgress): string => {
  if (progress.stage === "registering") return "Registering the dataset and adding its layer…";
  const bake = progress.bake;
  if (!bake) return "Starting…";
  if (bake.level === 0 && bake.total) {
    return `Reading and uploading the mask — ${Math.round((100 * (bake.scanned ?? 0)) / bake.total)}% of its chunks`;
  }
  return `Building and uploading level ${bake.level + 1} of ${bake.levels}`;
};

export const CommitMaskDesignDialog = ({
  sceneId,
  grid,
  chunks,
  remap,
  imageDatasetId,
  base,
  sourceLabel,
  objectCount,
  onBusy,
  onCommitted,
}: CommitMaskDesignDialogProps) => {
  const client = useMikro();
  const datalayer = useDatalayerEndpoint();
  const reader = useMemo(
    () => createWindowReader(() => (client && datalayer ? { client: client as MikroClient, datalayer } : null)),
    [client, datalayer],
  );
  useEffect(() => () => reader.dispose(), [reader]);
  const { closeDialog } = useDialog();
  const [name, setName] = useState("");
  const [progress, setProgress] = useState<MaskCommitProgress | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!datalayer) throw new Error("No datalayer is configured, so the mask has nowhere to be uploaded.");
      abort.current = new AbortController();
      onBusy(true);
      try {
        let commitBase: CommitBase | null = null;
        if (base) {
          const dims = baseDimsFor(grid, base);
          if (typeof dims === "string") throw new Error(dims);
          commitBase = {
            datasetId: base.datasetId,
            read: (coord: readonly number[], signal?: AbortSignal) => readBaseChunk(reader, grid, base, dims, coord, signal),
          };
        }
        return await commitMask({
          client,
          datalayer,
          sceneId,
          grid,
          chunks,
          remap,
          imageDatasetId,
          base: commitBase,
          name: name.trim() || defaultName,
          onProgress: setProgress,
          signal: abort.current.signal,
        });
      } finally {
        onBusy(false);
      }
    },
    { errorTitle: "Couldn't commit the mask", onSuccess: onCommitted },
  );

  const levels = grid.levels.length;
  const defaultName = base ? `${sourceLabel} (edited)` : `Mask of ${sourceLabel}`;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Commit mask</DialogTitle>
        {base ? (
          <DialogDescription>
            Your edits to {sourceLabel}
            {objectCount > 0 ? `, ${objectCount} new object${objectCount === 1 ? "" : "s"} among them,` : ""} saved as a
            new instance mask ({levels} level{levels === 1 ? "" : "s"}) and added to this scene as a label layer. The
            original stays as it is; the whole mask is read and uploaded again, so a large one takes a while.
          </DialogDescription>
        ) : (
          <DialogDescription>
            {objectCount} object{objectCount === 1 ? "" : "s"}, saved as a new instance mask derived from {sourceLabel} (
            {levels} level{levels === 1 ? "" : "s"}, only the parts that hold an object are uploaded) and added to this
            scene as a label layer.
          </DialogDescription>
        )}
      </DialogHeader>
      <DialogBody>
        <label className="flex flex-col gap-1 text-xs">
          Name
          <Input
            value={name}
            placeholder={defaultName}
            onChange={(event) => setName(event.target.value)}
            disabled={submitting}
          />
        </label>
        {progress && submitting && <div className="text-xs text-muted-foreground">{progressLine(progress)}</div>}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={() => closeDialog()} disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={submitting || (!base && objectCount === 0)}>
          {submitting ? "Committing…" : "Commit"}
        </Button>
      </DialogFooter>
    </>
  );
};
