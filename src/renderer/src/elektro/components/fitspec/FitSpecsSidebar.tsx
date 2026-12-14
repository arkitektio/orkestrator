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
  freeTargets,
  toFreeValueInput,
} from "../../lib/fitSpec";
import { FreeToggle } from "../editor/FreeToggle";

const REFETCH = { refetchQueries: ["DetailNeuronModel"] };

type Unlinked = PreflightDeleteFitSpecQuery["preflightDeleteFitSpec"]["unlinked"];

/** Asks the preflight first: deleting a spec unlinks the models fitted with it, and that is said before it goes. */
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
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{spec.name}</span>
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
            {f.bounds.lower} … {f.bounds.upper}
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

/** Pick the values to free and their bounds; saved as a new fit spec on the model. */
const FitSpecEditor = ({
  model,
  onDone,
}: {
  model: DetailNeuronModelFragment;
  onDone: () => void;
}) => {
  const targets = useMemo(() => freeTargets(model), [model]);
  const groups = useMemo(() => [...new Set(targets.map((t) => t.group))], [targets]);
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<Record<string, EditableBounds>>({});
  const [createFitSpec, { loading }] = useCreateFitSpecMutation(REFETCH);

  const picked = targets.filter((t) => chosen[t.key]);
  const problem =
    !name.trim()
      ? "Name the fit spec."
      : picked.length === 0
        ? "Free at least one value."
        : picked.map((t) => boundsProblem(chosen[t.key]) && `${t.label}: ${boundsProblem(chosen[t.key])}`).find(Boolean);

  const save = async () => {
    try {
      await createFitSpec({
        variables: {
          input: {
            neuronModel: model.id,
            name: name.trim(),
            free: picked.map((t) => toFreeValueInput(t, chosen[t.key])),
          },
        },
      });
      toast.success(`Fit spec "${name.trim()}" saved`);
      onDone();
    } catch (e) {
      reportError(e, "Couldn't save the fit spec");
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-md border p-2">
      <Input className="h-7" placeholder="name" value={name} onChange={(e) => setName(e.target.value)} />
      {groups.map((group) => (
        <div key={group} className="flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold">{group}</div>
          {targets
            .filter((t) => t.group === group)
            .map((t) => (
              <FreeToggle
                key={t.key}
                label={t.label}
                value={t.value}
                quantity={t.quantity}
                transform={t.transform}
                logAllowed={t.logAllowed}
                bounds={chosen[t.key] ?? null}
                onChange={(bounds) =>
                  setChosen(({ [t.key]: _, ...rest }) => (bounds ? { ...rest, [t.key]: bounds } : rest))
                }
              />
            ))}
        </div>
      ))}
      {problem && <p className="text-[11px] text-muted-foreground">{problem}</p>}
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={onDone}>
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
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">Fit specs</h2>
        {!editing && (
          <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => setEditing(true)}>
            <Plus className="h-3.5 w-3.5" /> New
          </Button>
        )}
      </div>
      {editing && <FitSpecEditor model={model} onDone={() => setEditing(false)} />}
      {model.fitSpecs.map((spec) => (
        <FitSpecCard key={spec.id} spec={spec} />
      ))}
      {!editing && model.fitSpecs.length === 0 && (
        <p className="text-xs text-muted-foreground">
          None yet. A fit spec names the values a fit may change, each within bounds.
        </p>
      )}
    </div>
  );
};
