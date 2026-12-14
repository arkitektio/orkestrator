import { reportError, toast } from "@/core/notify";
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
import { Input } from "@/core/ui/input";
import { ElektroFitSpec } from "@/core/linkers";
import { formatQuantityText } from "@/core/util/units";
import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  BoundsTransform,
  DetailNeuronModelFragment,
  FitSpecFragment,
  PreflightDeleteFitSpecQuery,
  useCreateFitSpecMutation,
  useDeleteFitSpecMutation,
  usePreflightDeleteFitSpecLazyQuery,
} from "../../api/graphql";
import {
  boundsProblem,
  describeFree,
  EditableBounds,
  FreeTarget,
  freeTargets,
  toFreeValueInput,
} from "../../lib/fitSpec";
import { FreeToggle } from "../editor/FreeToggle";
import { useMorphologyStore } from "../morphology/stores/morphologyStore";

const REFETCH = { refetchQueries: ["DetailNeuronModel"] };

type Unlinked = PreflightDeleteFitSpecQuery["preflightDeleteFitSpec"]["unlinked"];

/**
 * One spec: its name opens its page, its action button runs a fit with it. Deleting asks the
 * preflight first: the models fitted with it lose their link to it, and that is said before it goes.
 */
const FitSpecCard = ({ spec }: { spec: FitSpecFragment }) => {
  const [preflight, { loading: checking }] = usePreflightDeleteFitSpecLazyQuery({ fetchPolicy: "network-only" });
  const [deleteFitSpec, { loading: deleting }] = useDeleteFitSpecMutation(REFETCH);
  const [unlinked, setUnlinked] = useState<Unlinked | null>(null);

  const ask = async () => {
    const { data, error } = await preflight({ variables: { id: spec.id } });
    if (error || !data) reportError(error, "Couldn't check what deleting the fit spec would do");
    else setUnlinked(data.preflightDeleteFitSpec.unlinked);
  };
  const remove = () =>
    deleteFitSpec({ variables: { id: spec.id } }).catch((e) => reportError(e, "Couldn't delete the fit spec"));

  return (
    <div className="flex flex-col gap-1 rounded-md border border-border/60 p-2">
      <div className="flex items-center gap-1">
        <ElektroFitSpec.DetailLink object={spec} className="min-w-0 flex-1 truncate text-xs font-medium hover:underline">
          {spec.name}
        </ElektroFitSpec.DetailLink>
        <ElektroFitSpec.ObjectButton object={spec} />
        <Button
          size="sm"
          variant="ghost"
          className="h-6 w-6 flex-none p-0 text-muted-foreground"
          title="Delete fit spec"
          disabled={checking || deleting}
          onClick={ask}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      {spec.description && <p className="text-[11px] text-muted-foreground">{spec.description}</p>}
      {spec.free.map((f, i) => (
        <div key={i} className="flex flex-col text-[11px]">
          <span className="truncate font-mono text-muted-foreground">{describeFree(f)}</span>
          <span className="font-mono">
            {formatQuantityText(f.bounds.lower)} … {formatQuantityText(f.bounds.upper)}
            {f.bounds.transform === BoundsTransform.Log && " (log)"}
          </span>
        </div>
      ))}
      <AlertDialog open={unlinked !== null} onOpenChange={(open) => !open && setUnlinked(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the fit spec &ldquo;{spec.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {unlinked?.length
                ? `${unlinked.length === 1 ? "One model was" : `${unlinked.length} models were`} fitted with it. They stay, but lose their link to it and the fit recorded there (optimizer, loss, steps):`
                : "No model was fitted with it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!!unlinked?.length && (
            <ul className="max-h-40 list-disc overflow-y-auto pl-5 text-sm">
              {unlinked.map((m) => (
                <li key={m.id}>{m.name}</li>
              ))}
            </ul>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={remove}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

/** One free value in the draft list: where it acts, then its toggle and bounds. */
const DraftRow = ({ target, bounds }: { target: FreeTarget; bounds: EditableBounds | null }) => {
  const setFree = useMorphologyStore((s) => s.setFree);
  return (
    <FreeToggle
      label={target.scope.cell ? `${target.group} · ${target.label}` : target.label}
      value={formatQuantityText(target.value)}
      quantity={target.quantity}
      transform={target.transform}
      logAllowed={target.logAllowed}
      bounds={bounds}
      onChange={(next) => setFree(target.key, next)}
    />
  );
};

/**
 * The fit spec being drafted. Values in the cell are picked in the viewer's section panels
 * (and listed here once chosen, for their bounds); model-wide values are picked here. Every
 * value stays reachable under "All values", for the tree view.
 */
const FitSpecDraft = ({ model }: { model: DetailNeuronModelFragment }) => {
  const draft = useMorphologyStore((s) => s.fitDraft) ?? {};
  const endFitDraft = useMorphologyStore((s) => s.endFitDraft);
  const targets = useMemo(() => freeTargets(model), [model]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [createFitSpec, { loading }] = useCreateFitSpecMutation(REFETCH);

  const wide = targets.filter((t) => !t.scope.cell);
  const inCell = targets.filter((t) => t.scope.cell);
  const picked = targets.filter((t) => draft[t.key]);
  const pickedInCell = inCell.filter((t) => draft[t.key]);
  const problem = !name.trim()
    ? "Name the fit spec."
    : picked.length === 0
      ? "Free at least one value."
      : picked.map((t) => boundsProblem(draft[t.key]) && `${t.label}: ${boundsProblem(draft[t.key])}`).find(Boolean);

  const save = async () => {
    try {
      await createFitSpec({
        variables: {
          input: {
            neuronModel: model.id,
            name: name.trim(),
            description: description.trim() || undefined,
            free: picked.map((t) => toFreeValueInput(t, draft[t.key])),
          },
        },
      });
      toast.success(`Fit spec "${name.trim()}" saved`);
      endFitDraft();
    } catch (e) {
      reportError(e, "Couldn't save the fit spec");
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-md border p-2">
      <Input className="h-7" placeholder="name" value={name} onChange={(e) => setName(e.target.value)} />
      <Input
        className="h-7"
        placeholder="description (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="flex flex-col gap-1.5">
        <div className="text-[11px] font-semibold">In the cell</div>
        {pickedInCell.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Click a section in the viewer and switch on what a fit may change there. What you choose stays lit.
          </p>
        ) : (
          pickedInCell.map((t) => <DraftRow key={t.key} target={t} bounds={draft[t.key]} />)
        )}
      </div>

      {wide.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold">Whole model</div>
          {wide.map((t) => (
            <DraftRow key={t.key} target={t} bounds={draft[t.key] ?? null} />
          ))}
        </div>
      )}

      <details className="text-[11px]">
        <summary className="cursor-pointer text-muted-foreground">All values in the cell ({inCell.length})</summary>
        <div className="mt-1.5 flex flex-col gap-1.5">
          {inCell.map((t) => (
            <DraftRow key={t.key} target={t} bounds={draft[t.key] ?? null} />
          ))}
        </div>
      </details>

      {problem && <p className="text-[11px] text-muted-foreground">{problem}</p>}
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={endFitDraft}>
          Cancel
        </Button>
        <Button size="sm" disabled={!!problem || loading} onClick={save}>
          Save
        </Button>
      </div>
    </div>
  );
};

/**
 * The model's fit specs: which values a fit may change, within which bounds. The model
 * itself stays one set of values; a fit publishes a new model derived from it and a spec.
 */
export const FitSpecsSidebar = ({ model }: { model: DetailNeuronModelFragment }) => {
  const drafting = useMorphologyStore((s) => s.fitDraft !== null);
  const startFitDraft = useMorphologyStore((s) => s.startFitDraft);
  return (
    <div className="flex flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">Fit specs</h2>
        {!drafting && (
          <Button size="sm" variant="outline" className="h-7 gap-1" onClick={startFitDraft}>
            <Plus className="h-3.5 w-3.5" /> New
          </Button>
        )}
      </div>
      {drafting && <FitSpecDraft model={model} />}
      {model.fitSpecs.map((spec) => (
        <FitSpecCard key={spec.id} spec={spec} />
      ))}
      {!drafting && model.fitSpecs.length === 0 && (
        <p className="text-xs text-muted-foreground">
          None yet. A fit spec names the values a fit may change, each within bounds. Press New, then pick
          them on the cell.
        </p>
      )}
    </div>
  );
};
