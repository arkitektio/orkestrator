import { useEffect, useRef, useState } from "react";

import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { useMikro } from "@/mikro/api/funcs";
import { commitNewMask, type MaskCommitProgress, type MaskCommitResult } from "../commit/commitMask";
import type { MaskGrid } from "../grid/maskGrid";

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
  imageDatasetId: string;
  sourceLabel: string;
  objectCount: number;
  onBusy: (busy: boolean) => void;
  onCommitted: (result: MaskCommitResult) => void;
};

const progressLine = (progress: MaskCommitProgress): string => {
  switch (progress.stage) {
    case "baking":
      return progress.bake
        ? `Building the pyramid — level ${progress.bake.level + 1} of ${progress.bake.levels}`
        : "Building the pyramid…";
    case "uploading": {
      const pct =
        progress.upload && progress.upload.bytesTotal > 0
          ? ` ${Math.round((100 * progress.upload.bytesDone) / progress.upload.bytesTotal)}%`
          : "";
      return `Uploading level ${progress.level + 1} of ${progress.levels}${pct}`;
    }
    case "registering":
      return "Registering the dataset and adding its layer…";
  }
};

export const CommitMaskDesignDialog = ({
  sceneId,
  grid,
  chunks,
  imageDatasetId,
  sourceLabel,
  objectCount,
  onBusy,
  onCommitted,
}: CommitMaskDesignDialogProps) => {
  const client = useMikro();
  const datalayer = useDatalayerEndpoint();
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
        return await commitNewMask({
          client,
          datalayer,
          sceneId,
          grid,
          chunks,
          imageDatasetId,
          name: name.trim() || `Mask of ${sourceLabel}`,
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
  return (
    <>
      <DialogHeader>
        <DialogTitle>Commit mask</DialogTitle>
        <DialogDescription>
          {objectCount} object{objectCount === 1 ? "" : "s"}, saved as a new instance mask derived from {sourceLabel} (
          {levels} level{levels === 1 ? "" : "s"}, only the parts that hold an object are uploaded) and added to this
          scene as a label layer.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <label className="flex flex-col gap-1 text-xs">
          Name
          <Input
            value={name}
            placeholder={`Mask of ${sourceLabel}`}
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
        <Button onClick={() => void submit()} disabled={submitting || objectCount === 0}>
          {submitting ? "Committing…" : "Commit"}
        </Button>
      </DialogFooter>
    </>
  );
};
