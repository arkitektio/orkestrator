import { reportError } from "@/core/notify";
import { MikroEntity } from "@/core/linkers";
import type { Object } from "@/core/types";
import { X } from "lucide-react";
import { useDeleteInstanceMentionMutation, useGetInstanceMentionsQuery } from "../../api/graphql";
import { featureTag } from "./features";
import { LinkFeature } from "./LinkFeature";
import { MentionContext } from "./Measurements";
import { instanceFilterOf, instanceVerbOf, type MentionTarget, targetOf } from "./mentionTargets";

/**
 * Which feature of which thing this data is about (or, a shape, is). A place is one thing:
 * while it has none, the search to link one sits right here.
 */
export const WhatItIs = ({ target, title = true }: { target: MentionTarget; title?: boolean }) => {
  const instances = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  const [deleteInstance] = useDeleteInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });
  const rows = instances.data?.instanceMentions ?? [];
  const verb = instanceVerbOf(target).toLowerCase();

  return (
    <section className="grid gap-2 p-3">
      {title && <h3 className="text-xs font-medium uppercase text-muted-foreground">{verb}</h3>}
      {rows.map((mention) => (
        <div key={mention.id} className="group flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">
            {featureTag(mention.feature) && <span className="text-muted-foreground">{featureTag(mention.feature)} of </span>}
            <MikroEntity.DetailLink object={mention.entity} className="font-medium">
              {mention.entity.name}
            </MikroEntity.DetailLink>
            <span className="text-muted-foreground"> · {mention.entity.kind.label}</span>
            <MentionContext mention={{ ...mention, feature: "general" }} />
          </span>
          <button
            type="button"
            className="opacity-0 transition-opacity group-hover:opacity-100"
            onClick={() => deleteInstance({ variables: { id: mention.id } }).catch((error) => reportError(error, "Couldn't unlink it"))}
            aria-label="Unlink"
          >
            <X className="h-3 w-3 text-muted-foreground" />
          </button>
        </div>
      ))}
      {instances.data && rows.length === 0 && <LinkFeature target={target} />}
    </section>
  );
};

/** What this data says about things (a `knowledge` page section on mikro's data pages). */
export const EntitiesSection = ({ identifier, object }: { identifier: string; object: Object }) => {
  const target = targetOf(identifier, object.id);
  return target ? <WhatItIs target={target} /> : null;
};

/** What a place is, in a few words ("ais › start of Neuron 7"), or null while it is nothing. */
export const useWhatItIs = (target: MentionTarget): string | null | undefined => {
  const { data } = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  if (!data) return undefined;
  const [first] = data.instanceMentions;
  if (!first) return null;
  const tag = featureTag(first.feature);
  return tag ? `${tag} of ${first.entity.name}` : first.entity.name;
};
