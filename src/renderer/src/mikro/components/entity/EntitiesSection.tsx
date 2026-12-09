import { useDialog } from "@/core/dialogs/registry";
import { MentionContext } from "./Measurements";
import { reportError } from "@/core/notify";
import { MikroEntity, MikroEntityKind } from "@/core/linkers";
import type { Object } from "@/core/types";
import { Button } from "@/core/ui/button";
import { X } from "lucide-react";
import {
  ClassVerb,
  useDeleteClassMentionMutation,
  useDeleteInstanceMentionMutation,
  useGetClassMentionsQuery,
  useGetInstanceMentionsQuery,
} from "../../api/graphql";
import { coordinatesLabel } from "./entityFacts";
import { classFilterOf, classVerbOf, instanceFilterOf, instanceVerbOf, type MentionTarget, targetOf } from "./mentionTargets";

const Row = ({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) => (
  <li className="group flex items-center justify-between gap-2 text-sm">
    <span className="min-w-0 truncate">{children}</span>
    <button
      type="button"
      className="opacity-0 transition-opacity group-hover:opacity-100"
      onClick={onRemove}
      aria-label="Remove mention"
    >
      <X className="h-3 w-3 text-muted-foreground" />
    </button>
  </li>
);

const Mentions = ({ target }: { target: MentionTarget }) => {
  const { openDialog } = useDialog();
  const classFilter = classFilterOf(target);
  const instances = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  const classes = useGetClassMentionsQuery({ variables: { filters: classFilter }, skip: !classFilter });
  const [deleteInstance] = useDeleteInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });
  const [deleteClass] = useDeleteClassMentionMutation({ refetchQueries: ["GetClassMentions"] });
  const remove = (run: () => Promise<unknown>) => () => run().catch((error) => reportError(error, "Couldn't remove the mention"));

  const instanceRows = instances.data?.instanceMentions ?? [];
  const classRows = classes.data?.classMentions ?? [];
  const verb = instanceVerbOf(target).toLowerCase();

  return (
    <div className="grid gap-3 p-3">
      <section className="grid gap-1">
        <h3 className="text-xs font-medium uppercase text-muted-foreground">{verb}</h3>
        {instanceRows.length === 0 && <p className="text-xs text-muted-foreground">No entity yet.</p>}
        <ul className="grid gap-1">
          {instanceRows.map((mention) => (
            <Row key={mention.id} onRemove={remove(() => deleteInstance({ variables: { id: mention.id } }))}>
              <MikroEntity.DetailLink object={mention.entity} className="font-medium">
                {mention.entity.name}
              </MikroEntity.DetailLink>
              <span className="text-muted-foreground"> · {mention.entity.kind.label}</span>
              {mention.label != null && <span className="text-muted-foreground"> · label {mention.label}</span>}
              <MentionContext mention={mention} />
            </Row>
          ))}
        </ul>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => openDialog("mentionentity", { target }, { size: "medium" })}>
          {target.kind === "annotation" ? "Marks a feature…" : "Measures a feature…"}
        </Button>
      </section>
      {classVerbOf(target) && (
        <section className="grid gap-1">
          <h3 className="text-xs font-medium uppercase text-muted-foreground">{classVerbOf(target)?.toLowerCase()}</h3>
          {classRows.length === 0 && <p className="text-xs text-muted-foreground">No kind yet.</p>}
          <ul className="grid gap-1">
            {classRows.map((mention) => {
              const where = coordinatesLabel(mention.anchor?.coordinates ?? mention.segmentation?.coordinates);
              return (
                <Row key={mention.id} onRemove={remove(() => deleteClass({ variables: { id: mention.id } }))}>
                  {mention.verb === ClassVerb.Detects && <span className="text-muted-foreground">detects </span>}
                  <MikroEntityKind.DetailLink object={mention.kind} className="font-medium">
                    {mention.kind.label}
                  </MikroEntityKind.DetailLink>
                  {where && <span className="text-muted-foreground"> · {where}</span>}
                  {mention.label != null && <span className="text-muted-foreground"> · label {mention.label}</span>}
                </Row>
              );
            })}
          </ul>
          <Button variant="outline" size="sm" className="justify-self-start" onClick={() => openDialog("classifyas", { target }, { size: "medium" })}>
            {target.kind === "annotation" ? "Classify as…" : "Shows kind…"}
          </Button>
        </section>
      )}
    </div>
  );
};

/** What this data says about things (a `knowledge` page section on mikro's data pages). */
export const EntitiesSection = ({ identifier, object }: { identifier: string; object: Object }) => {
  const target = targetOf(identifier, object.id);
  return target ? <Mentions target={target} /> : null;
};
