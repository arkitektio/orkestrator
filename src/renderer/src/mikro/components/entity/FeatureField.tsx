import { useHasRoles } from "@/core/connection/roles";
import { CreateableSearchField, type SearchOptions } from "@/core/forms/CreateableSearchField";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import {
  type KindFeatureFragment,
  useAddKindFeatureMutation,
  useAnnotationShapeKindQuery,
  useEntityKindFeaturesQuery,
} from "../../api/graphql";
import { CURATOR_ROLES, featureKeyOf, featureLabel, GENERAL_FEATURE, linkableOf, offeredFeatures, placeOf } from "./features";
import type { MentionTarget } from "./mentionTargets";

type Kind = { id: string; features: readonly KindFeatureFragment[] };

/**
 * Which feature of the entity or kind a link names: `general` (the whole thing), `soma`, `ais.start`.
 * Only the features this place may link to are offered; typing a new name adds one to the kind,
 * taking this kind of place.
 */
export const FeatureField = ({ kind, target, name = "feature" }: { kind: Kind | undefined; target: MentionTarget; name?: string }) => {
  const { control } = useFormContext();
  const chosen = useWatch({ control, name }) as string | undefined;
  const { data } = useAnnotationShapeKindQuery({ variables: { id: target.id }, skip: target.kind !== "annotation" });
  const place = placeOf(target, data?.annotation.kind);
  const offered = useMemo(() => offeredFeatures(kind?.features ?? [], place), [kind?.features, place.identifier, place.annotationKind]);
  // A feature just made is offered before the kind's query has caught up.
  const latest = useRef(offered);
  latest.current = offered;
  const [addFeature] = useAddKindFeatureMutation();

  const search = useCallback(
    async ({ search, values }: SearchOptions) => {
      const needle = search?.trim().toLowerCase();
      return latest.current
        .filter((feature) => (values ? values.map(String).includes(feature.key) : !needle || `${feature.key} ${featureLabel(feature)}`.toLowerCase().includes(needle)))
        .map((feature) => ({ value: feature.key, label: featureLabel(feature) }));
    },
    [offered],
  );
  const curator = useHasRoles(CURATOR_ROLES);
  const create = useCallback(
    async (typed: string) => {
      if (!curator) throw new Error("A curator adds new features");
      if (!kind) throw new Error("Pick what it is of first");
      const made = featureKeyOf(typed);
      if (!made) throw new Error(`Name the feature with letters: ${JSON.stringify(typed)}`);
      const { data } = await addFeature({
        variables: { input: { kind: kind.id, feature: { key: made.key, label: made.label, linkables: [linkableOf(place)] } } },
      });
      latest.current = offeredFeatures(data?.addKindFeature.features ?? [], place);
      return made.key;
    },
    [addFeature, curator, kind, place.identifier, place.annotationKind],
  );

  if (!kind) return null;
  const selected = offered.find((feature) => feature.key === chosen);
  return (
    <CreateableSearchField
      name={name}
      label="Feature"
      search={search}
      create={create}
      commandPlaceholder="Search or name a new feature"
      description={selected?.description ?? (curator ? "Which part of it: the whole thing, or one of its features. Type a new name to add one." : "Which part of it: the whole thing, or one of its features.")}
    />
  );
};

/**
 * Which feature of `entity` data is about, offered from its kind's features: for a picker whose
 * entity changes, back to the whole thing whenever it does.
 */
export const EntityFeatureField = ({ entity, target, name = "feature" }: { entity?: string; target: MentionTarget; name?: string }) => {
  const { data } = useEntityKindFeaturesQuery({ variables: { id: entity ?? "" }, skip: !entity });
  const { setValue } = useFormContext();
  useEffect(() => setValue(name, GENERAL_FEATURE), [entity, name, setValue]);
  if (!entity) return null;
  return <FeatureField kind={data?.entity.kind} target={target} name={name} />;
};
