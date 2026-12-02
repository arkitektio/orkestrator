import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { RekuestMaterializedBlok } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle,
} from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Skeleton } from "@/core/ui/skeleton";
import { cn } from "@/core/util/utils";
import {
  ComponentContext,
  RemixCandidateFragment,
  useRemixBlokMutation,
  useRemixCandidatesQuery,
  useRemixSelectionQuery,
} from "@/rekuest/api/graphql";
import { Check, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { OwnBlokLogo } from "../components/logo/OwnBlokLogo";

const blokName = (candidate: RemixCandidateFragment) => candidate.name || candidate.blok.name;

/** One agent's blok: its logo, its name, the agent it belongs to. */
const CandidateLine = ({ candidate }: { candidate: RemixCandidateFragment }) => (
  <>
    <OwnBlokLogo blok={candidate.blok} className="h-4 w-4 shrink-0 text-muted-foreground" />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm">{blokName(candidate)}</span>
      {candidate.declaredBy && (
        <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          <span
            className={cn(
              "h-1.5 w-1.5 shrink-0 rounded-full",
              candidate.declaredBy.connected ? "bg-success" : "bg-muted-foreground/40",
            )}
          />
          {candidate.declaredBy.name}
        </span>
      )}
    </span>
  </>
);

/**
 * Remix agents' own bloks into one blok of your own: their panels side by
 * side (or their scenes in one scene), running on the agents they came from.
 * Opens on the bloks it was asked for; more of the same kind, from any agent,
 * are added from the list under them. The new blok opens when it is made.
 */
export const RemixBlokDialog = (props: { materializedBloks: string[] }) => {
  const navigate = useNavigate();
  const { closeDialog } = useDialog();
  const [chosen, setChosen] = useState<RemixCandidateFragment[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");

  const start = useRemixSelectionQuery({ variables: { ids: props.materializedBloks } });
  useEffect(() => {
    const found = start.data?.materializedBloks;
    if (!found) return;
    // Kept in the order they were asked for.
    const byId = new Map(found.map((candidate) => [candidate.id, candidate]));
    setChosen(
      props.materializedBloks
        .map((id) => byId.get(id))
        .filter((candidate): candidate is RemixCandidateFragment => !!candidate?.declaredBy),
    );
  }, [start.data, props.materializedBloks]);

  // Asked for, but a blok of your own already (or not found): left out, and said so.
  const leftOut = start.data
    ? props.materializedBloks.length -
      start.data.materializedBloks.filter((candidate) => candidate.declaredBy).length
    : 0;

  // Everything in one remix draws the same way: what the first one is decides.
  const context = chosen[0]?.blok.context;
  const candidates = useRemixCandidatesQuery({
    variables: {
      contexts: context ? [context] : [ComponentContext.Panel, ComponentContext.Scene],
      search: search || undefined,
    },
    skip: start.loading,
  });
  const chosenIds = useMemo(() => new Set(chosen.map((candidate) => candidate.id)), [chosen]);
  const more = (candidates.data ?? candidates.previousData)?.materializedBloks.filter(
    (candidate) => !chosenIds.has(candidate.id) && candidate.blok.context !== ComponentContext.Logo,
  );

  const suggestedName = [...new Set(chosen.map(blokName))].join(" + ");
  const [remix] = useRemixBlokMutation({ refetchQueries: ["AgentBloks", "ListMaterializedBloks"] });
  const { submit, submitting } = useDialogSubmit(
    async () => {
      const { data } = await remix({
        variables: {
          input: {
            materializedBloks: chosen.map((candidate) => candidate.id),
            name: name.trim() || null,
          },
        },
      });
      if (!data) throw new Error("The remix came back empty");
      return data.remixBlok;
    },
    {
      errorTitle: "Couldn't remix these bloks",
      onSuccess: (made) => navigate(RekuestMaterializedBlok.linkBuilder(made.id)),
    },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Remix</DialogTitle>
        <DialogDescription>
          Use what agents bring in a blok of your own. Each one keeps running on its own agent; panels
          sit side by side, scenes are drawn as one. You can change it afterwards; the originals stay
          as they are.
        </DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-4">
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium text-muted-foreground">In this remix</h3>
            {leftOut > 0 && (
              <p className="text-xs text-muted-foreground">
                {leftOut === 1 ? "One of them is" : `${leftOut} of them are`} not something an agent
                brings, so {leftOut === 1 ? "it is" : "they are"} left out: remix what agents bring.
              </p>
            )}
            {start.loading ? (
              <Skeleton className="h-10 w-full" />
            ) : chosen.length === 0 ? (
              <p className="rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground">
                Nothing yet. Add a panel or a scene an agent brings from the list below.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {chosen.map((candidate) => (
                  <li
                    key={candidate.id}
                    className="flex items-center gap-2.5 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1.5"
                  >
                    <CandidateLine candidate={candidate} />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0"
                      title="Leave it out"
                      onClick={() => setChosen((all) => all.filter((each) => each.id !== candidate.id))}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium text-muted-foreground">
              Add {context === ComponentContext.Scene ? "scenes" : context ? "panels" : "panels or scenes"} other agents bring
            </h3>
            <Input
              value={search}
              placeholder="Search by name…"
              onChange={(event) => setSearch(event.target.value)}
            />
            <ul className="flex flex-col">
              {more === undefined ? (
                <Skeleton className="h-8 w-full" />
              ) : more.length === 0 ? (
                <li className="px-2.5 py-2 text-xs text-muted-foreground">Nothing else to add.</li>
              ) : (
                more.map((candidate) => (
                  <li key={candidate.id}>
                    <button
                      type="button"
                      className="group flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-muted/50"
                      onClick={() => setChosen((all) => [...all, candidate])}
                    >
                      <CandidateLine candidate={candidate} />
                      <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </section>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Name</span>
            <Input
              value={name}
              placeholder={suggestedName || "Name of your blok"}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={closeDialog} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || chosen.length === 0}>
            <Check className="mr-2 h-4 w-4" />
            Remix {chosen.length > 1 ? `${chosen.length} bloks` : ""}
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};

export default RemixBlokDialog;
