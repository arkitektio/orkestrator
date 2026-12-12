import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/core/ui/alert-dialog";
import { Button } from "@/core/ui/button";
import { CardFrame } from "@/core/ui/card-frame";
import Timestamp from "@/core/ui/timestamp";
import { reportErrorAs, toast } from "@/core/notify";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { useState } from "react";

/** One trashing (koherent): what went, with what, by whom and when. */
export type TrashRow = {
  id: string;
  rootId: string;
  /** Django label of what was trashed: `finance.Category`. */
  rootModel: string;
  /** Rows per model that went with it: `{ "finance.CategoryRule": 2 }`. */
  contents: unknown;
  createdAt: string;
  user?: { sub: string } | null;
};

/** A model label as said: `finance.CategoryRule` → "category rule", unless `labels` names it. */
const sayModel = (model: string, labels: Record<string, string>) =>
  labels[model] ?? (model.split(".").pop() ?? model).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();

const plural = (word: string) =>
  /[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : /(s|x|ch|sh)$/.test(word) ? word + "es" : word + "s";

/** What went along with the root, as "2 category rules, 1 budget". */
const alongWith = (row: TrashRow, labels: Record<string, string>) => {
  const counts = row.contents && typeof row.contents === "object" ? (row.contents as Record<string, number>) : {};
  return Object.entries(counts)
    .map(([model, n]) => (model === row.rootModel ? [model, n - 1] as const : [model, n] as const))
    .filter(([, n]) => n > 0)
    .map(([model, n]) => `${n} ${n === 1 ? sayModel(model, labels) : plural(sayModel(model, labels))}`)
    .join(", ");
};

/**
 * The trash of one service: a card per trashing with Restore, and Purge for
 * whoever may (`canPurge`; the server checks again). Queries and mutations
 * stay with the module.
 */
export const TrashGrid = ({
  rows,
  loading,
  labels = {},
  canPurge,
  onRestore,
  onPurge,
  emptyDescription = "Nothing is in the trash.",
}: {
  rows?: TrashRow[];
  loading?: boolean;
  labels?: Record<string, string>;
  canPurge: boolean;
  onRestore: (id: string) => Promise<unknown>;
  onPurge: (id: string) => Promise<unknown>;
  emptyDescription?: string;
}) => {
  const [purging, setPurging] = useState<TrashRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = (row: TrashRow, fn: (id: string) => Promise<unknown>, done: string, failed: string) => {
    setBusy(row.id);
    fn(row.id)
      .then(() => toast.success(done))
      .catch(reportErrorAs(failed))
      .finally(() => setBusy(null));
  };

  if (!rows?.length)
    return <p className="p-3 text-sm text-muted-foreground">{loading ? "Loading…" : emptyDescription}</p>;

  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5 p-3">
        {rows.map((row) => {
          const model = sayModel(row.rootModel, labels);
          const along = alongWith(row, labels);
          return (
            <CardFrame
              key={row.id}
              tone="plain"
              icon={Trash2}
              stacked
              title={
                <span className="truncate first-letter:uppercase">
                  {model} <span className="font-mono text-xs text-muted-foreground">#{row.rootId}</span>
                </span>
              }
              facts={[
                ...(along ? [{ content: `with ${along}` }] : []),
                {
                  at: "end" as const,
                  content: (
                    <span className="flex min-w-0 items-center gap-1">
                      <Timestamp date={row.createdAt} relative />
                      {row.user && <StructureDisplay identifier="@lok/user" id={row.user.sub} variant="chip" />}
                    </span>
                  ),
                },
              ]}
              footer={
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7"
                    disabled={busy === row.id}
                    onClick={() => run(row, onRestore, `Restored the ${model}`, `Couldn't restore the ${model}`)}
                  >
                    <ArchiveRestore className="mr-1 h-3.5 w-3.5" />
                    Restore
                  </Button>
                  {canPurge && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-destructive"
                      disabled={busy === row.id}
                      onClick={() => setPurging(row)}
                    >
                      Purge
                    </Button>
                  )}
                </span>
              }
            />
          );
        })}
      </div>
      <AlertDialog open={purging !== null} onOpenChange={(open) => !open && setPurging(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete for good?</AlertDialogTitle>
            <AlertDialogDescription>
              The {purging && sayModel(purging.rootModel, labels)} and everything trashed with it are deleted and
              cannot be restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => purging && run(purging, onPurge, "Deleted for good", "Couldn't purge it")}
            >
              Delete for good
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
