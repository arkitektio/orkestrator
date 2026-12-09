import { ChoicesField } from "@/core/forms/ChoicesField";
import { useEffect, useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useAnnotationShapeKindQuery, useEntityKindFeaturesQuery, type KindFeatureFragment } from "../../api/graphql";
import { featureLabel, GENERAL_FEATURE, offeredFeatures, placeOf } from "./features";
import type { MentionTarget } from "./mentionTargets";

/**
 * Which feature of the entity or kind a link names: `general` (the whole thing), `soma`, `ais.start`.
 * For a place that would *be* the feature (`isLink`), only the features it fits are offered.
 */
export const FeatureField = ({
  features,
  target,
  isLink,
  name = "feature",
}: {
  features: readonly KindFeatureFragment[] | undefined;
  target: MentionTarget;
  isLink: boolean;
  name?: string;
}) => {
  const { control } = useFormContext();
  const chosen = useWatch({ control, name }) as string | undefined;
  const { data } = useAnnotationShapeKindQuery({ variables: { id: target.id }, skip: target.kind !== "annotation" });
  const place = placeOf(target, data?.annotation.kind);
  const offered = useMemo(() => offeredFeatures(features ?? [], place, isLink), [features, place.identifier, place.annotationKind, isLink]);
  const options = useMemo(
    () => offered.map((feature) => ({ value: feature.key, label: featureLabel(feature), description: feature.description ?? undefined })),
    [offered],
  );
  if (!features) return null;
  const selected = offered.find((feature) => feature.key === chosen);
  const declaresNone = features.length <= 1;

  return (
    <ChoicesField
      name={name}
      label="Feature"
      options={options}
      description={
        selected?.description ??
        (declaresNone ? "This kind declares no features yet, so the link is to the whole thing. A curator adds features on the kind's page." : "Which part of it: the whole thing, or one its kind declares.")
      }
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
  return <FeatureField features={data?.entity.kind.features} target={target} isLink={false} name={name} />;
};
