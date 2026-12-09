import { useDialog } from "@/core/dialogs/registry";
import { DialogBody, DialogDescription, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { InstanceVerb } from "../../api/graphql";
import { LinkFeature } from "../../components/entity/LinkFeature";
import { instanceVerbOf, type MentionTarget } from "../../components/entity/mentionTargets";

/** The sidebar's link, from the menu: which feature of which thing this data is about, or a shape is. */
export const MentionEntityForm = ({ target }: { target: MentionTarget }) => {
  const { closeDialog } = useDialog();
  const marks = instanceVerbOf(target) === InstanceVerb.Marks;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{marks ? "Marks a feature" : "Measures a feature"}</DialogTitle>
        <DialogDescription>{marks ? "This shape is a feature of one thing: the soma of Neuron 7." : "This data is about a feature of one thing: the soma of Neuron 7."}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <LinkFeature target={target} onLinked={closeDialog} />
      </DialogBody>
    </>
  );
};
