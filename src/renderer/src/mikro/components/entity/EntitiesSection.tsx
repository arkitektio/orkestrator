import { reportError } from "@/core/notify";
import { MikroEntity, MikroEntityKind } from "@/core/linkers";
import type { Object } from "@/core/types";
import { X } from "lucide-react";
import {
  ClassVerb,
  useDeleteClassMentionMutation,
  useDeleteInstanceMentionMutation,
  useGetClassMentionsQuery,
  useGetInstanceMentionsQuery,
} from "../../api/graphql";
import { AboutEntities } from "./EntityKnowledge";
import { featureTag } from "./features";
import { LinkFeature } from "./LinkFeature";
import { MentionContext } from "./Measurements";
import { classFilterOf, instanceFilterOf, instanceVerbOf, type MentionTarget, targetOf } from "./mentionTargets";

/** A shape said only to be some thing of a kind: "a Neuron's AIS" (its class mentions that classify). */
const useClassified = (target: MentionTarget) => {
  const filters = target.kind === "annotation" ? classFilterOf(target) : undefined;
  const { data } = useGetClassMentionsQuery({ variables: { filters }, skip: !filters });
  return { loaded: !filters || !!data, rows: (data?.classMentions ?? []).filter((m) => m.verb === ClassVerb.Classifies) };
};

const anyOf = (kind: string, feature: string | null | undefined) => {
  const tag = featureTag(feature);
  return tag ? `a ${kind}'s ${tag}` : `a ${kind}`;
};

/**
 * Which feature of which thing this data is about (or, a shape, is). A place is one thing:
 * while it has none, the search to link one sits right here.
 */
export const WhatItIs = ({ target, title = true }: { target: MentionTarget; title?: boolean }) => {
  const instances = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  const [deleteInstance] = useDeleteInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });
  const [deleteClass] = useDeleteClassMentionMutation({ refetchQueries: ["GetClassMentions"] });
  const classified = useClassified(target);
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
      {classified.rows.map((mention) => (
        <div key={mention.id} className="group flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">
            <MikroEntityKind.DetailLink object={mention.kind} className="font-medium">
              {anyOf(mention.kind.label, mention.feature)}
            </MikroEntityKind.DetailLink>
            <span className="text-muted-foreground"> · no particular one</span>
          </span>
          <button
            type="button"
            className="opacity-0 transition-opacity group-hover:opacity-100"
            onClick={() => deleteClass({ variables: { id: mention.id } }).catch((error) => reportError(error, "Couldn't unlink it"))}
            aria-label="Unlink"
          >
            <X className="h-3 w-3 text-muted-foreground" />
          </button>
        </div>
      ))}
      {/* Until it names a particular thing, the search stays: saying which one replaces "a Neuron's AIS". */}
      {instances.data && classified.loaded && rows.length === 0 && <LinkFeature target={target} />}
    </section>
  );
};

/**
 * What this data says about things (a `knowledge` page section on mikro's data pages), and
 * for each of them what happened to it, the projects it is in and its attributes.
 */
export const EntitiesSection = ({ identifier, object }: { identifier: string; object: Object }) => {
  const target = targetOf(identifier, object.id);
  if (!target) return null;
  return (
    <>
      <WhatItIs target={target} />
      <AboutEntities target={target} />
    </>
  );
};

/** What a place is, in a few words ("ais › start of Neuron 7"), or null while it is nothing. */
export const useWhatItIs = (target: MentionTarget): string | null | undefined => {
  const { data } = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  const classified = useClassified(target);
  if (!data || !classified.loaded) return undefined;
  const [first] = data.instanceMentions;
  if (!first) {
    const [some] = classified.rows;
    return some ? anyOf(some.kind.label, some.feature) : null;
  }
  const tag = featureTag(first.feature);
  return tag ? `${tag} of ${first.entity.name}` : first.entity.name;
};
