import { useHasRoles } from "@/core/connection/roles";
import { useAction } from "@/core/smart/localactions/registry";
import { usePerformAction } from "@/core/smart/localactions/useLocalAction";
import { Structure } from "@/core/types";
import {
  useUpdateArrayDatasetNameMutation,
  useUpdateFileMutation,
  useUpdateFolderMutation,
  useUpdateTableDatasetNameMutation,
} from "@/mikro/api/graphql";
import { useCallback, useRef } from "react";

/** The kinds that can be renamed in place: the ones mikro has a rename for. */
export const RENAMEABLE_KINDS = ["Folder", "File", "ArrayDataset", "TableDataset"] as const;
export type RenameableKind = (typeof RENAMEABLE_KINDS)[number];

export const isRenameable = (kind: string): kind is RenameableKind =>
  (RENAMEABLE_KINDS as readonly string[]).includes(kind);

/**
 * Rename one item by kind. Each mutation answers with `id` and `name`, so the
 * cache — and every row, chip and title showing it — follows on its own.
 * Rejects on failure; the caller reports it.
 */
export const useExplorerRename = () => {
  const [updateFolder] = useUpdateFolderMutation();
  const [updateFile] = useUpdateFileMutation();
  const [updateArrayDataset] = useUpdateArrayDatasetNameMutation();
  const [updateTableDataset] = useUpdateTableDatasetNameMutation();

  return useCallback(
    (kind: RenameableKind, id: string, name: string): Promise<unknown> => {
      const variables = { id, name };
      switch (kind) {
        case "Folder":
          return updateFolder({ variables });
        case "File":
          return updateFile({ variables });
        case "ArrayDataset":
          return updateArrayDataset({ variables });
        case "TableDataset":
          return updateTableDataset({ variables });
      }
    },
    [updateFolder, updateFile, updateArrayDataset, updateTableDataset],
  );
};

/**
 * One kind's delete local action, run on demand. The same action the smart
 * menu offers, so the Delete key asks the same question (preflight, cascade,
 * confirm) and nothing about deleting is written twice.
 */
const useDeleteRunner = (
  actionId: Parameters<typeof useAction>[0],
  identifier: string,
  targets: Structure[],
  onDone: () => void,
) => {
  const action = useAction(actionId);
  const allowed = useHasRoles(action?.roles);
  const mine = targets.filter((target) => target.identifier === identifier);
  const { assign, confirmationDialog } = usePerformAction({
    action,
    actionId,
    state: { left: mine, isCommand: false },
    onDone,
  });
  return {
    /** Runs when there is something of this kind to delete; resolves when done. */
    run: action && allowed && mine.length > 0 ? assign : null,
    confirmationDialog,
  };
};

/**
 * Delete what is selected in the explorer, kind by kind. Each kind's action
 * filters the selection to its own kind and asks on its own, so a mixed
 * selection is asked about once per kind. Kinds without a delete (meshes,
 * networks, annotation collections) are left alone.
 */
export const useExplorerDelete = (targets: Structure[], onDone: () => void) => {
  const runners = [
    useDeleteRunner("delete-mikro-folder", "@mikro/folder", targets, onDone),
    useDeleteRunner("delete-mikro-file", "@mikro/file", targets, onDone),
    useDeleteRunner("delete-mikro-arrayDataset", "@mikro/arraydataset", targets, onDone),
    useDeleteRunner("delete-mikro-tableDataset", "@mikro/tabledataset", targets, onDone),
    useDeleteRunner("delete-fixture", "@mikro/fixture", targets, onDone),
  ];
  // The runs are sequential (one question at a time); a second Delete while
  // they are asking is ignored rather than stacking dialogs.
  const running = useRef(false);

  const deleteSelected = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      for (const runner of runners) {
        if (runner.run) await runner.run();
      }
    } finally {
      running.current = false;
    }
    // `runners` is rebuilt every render with the current targets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, runners.map((runner) => runner.run));

  return {
    deleteSelected,
    canDelete: runners.some((runner) => runner.run !== null),
    confirmationDialogs: (
      <>
        {runners.map((runner, index) => (
          <span key={index} className="contents">
            {runner.confirmationDialog}
          </span>
        ))}
      </>
    ),
  };
};
