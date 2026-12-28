import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { BrainCircuit } from "lucide-react";
import { useEffect, useState } from "react";
import { InstanceVerb } from "../../api/graphql";
import { atlasName, useAtlasSuggestion, useStartAtlasRegistration } from "../../components/atlas/AtlasPrompt";
import { IconTile } from "../../components/knowledge/icons";
import { type Linked, LinkFeature } from "../../components/entity/LinkFeature";
import { instanceVerbOf, type MentionTarget } from "../../components/entity/mentionTargets";

/**
 * The sidebar's link, from the menu: which feature of which thing this data is about, or a
 * shape is. Data is offered the newest samples before anything is typed; an image, once
 * linked, is offered the atlas for what it now measures when it lies in none yet.
 */
export const MentionEntityForm = ({ target }: { target: MentionTarget }) => {
  const { closeDialog } = useDialog();
  const [linked, setLinked] = useState<Linked | null>(null);
  const marks = instanceVerbOf(target) === InstanceVerb.Marks;

  if (linked) return <AfterLink dataset={target.id} linked={linked} />;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{marks ? "Marks a feature" : "What was this taken of?"}</DialogTitle>
        <DialogDescription>
          {marks
            ? "This shape is a feature of one thing: the soma of Neuron 7."
            : "Pick a recent sample, or search for any thing, or a part of one: the soma of Neuron 7."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {/* Only an image lies in an atlas region; anything else is done once linked. */}
        <LinkFeature expanded target={target} onLinked={target.kind === "dataset" ? setLinked : () => closeDialog()} />
      </DialogBody>
    </>
  );
};

/** Linked: the atlas for what the image now measures, when it lies in none yet; else closed. */
const AfterLink = ({ dataset, linked }: { dataset: string; linked: Linked }) => {
  const { closeDialog } = useDialog();
  // Asked fresh: the suggestion follows from the link just made.
  const { loaded, suggestion } = useAtlasSuggestion(dataset, "network-only");
  const start = useStartAtlasRegistration(dataset);

  useEffect(() => {
    if (loaded && !suggestion) closeDialog();
  }, [loaded, suggestion, closeDialog]);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Measures {linked.name}</DialogTitle>
        <DialogDescription>
          {suggestion
            ? `${linked.name} has an atlas. Say which region this dataset lies within, and it is found by region.`
            : "Linked."}
        </DialogDescription>
      </DialogHeader>
      {suggestion && (
        <>
          <DialogBody>
            <div className="flex items-center gap-3 rounded-xl border border-border/60 p-3">
              <IconTile icon={BrainCircuit} size="lg" />
              <div className="grid min-w-0">
                <span className="truncate text-sm font-medium">{atlasName(suggestion)}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {suggestion.species ? `${suggestion.species.label} atlas · ` : ""}the dataset lies in no region yet
                </span>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => closeDialog()}>
              Later
            </Button>
            <Button onClick={start}>Register in atlas…</Button>
          </DialogFooter>
        </>
      )}
    </>
  );
};
