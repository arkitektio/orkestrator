import { useMemo } from "react";

import type { SmartSectionSelection } from "@/core/smart/extensions/section";
import { descriptorsOf, structure } from "@/core/smart/structure";
import { ErrorNote } from "@/core/ui/error-note";
import { useAtlasRegistrationPairQuery } from "@/mikro/api/graphql";

import { FloatRunMenu } from "../scene/platform/float/FloatRunMenu";

/**
 * Only what takes the PAIR, by section id (rekuest's and kabinet's, each behind its own
 * guard): what runs on it, and what could be installed to.
 */
const REGISTRATION_SECTIONS: SmartSectionSelection = {
  only: ["rekuest.shortcuts", "rekuest.actions", "kabinet.definitions"],
};

/**
 * The functions that register this dataset in this atlas: `f(ArrayDataset, Atlas, ...)`,
 * in that order, whatever they are called. Both go out with their descriptors, so a
 * port's `requires` narrows the list: a function made for one atlas (`@mikro/atlas`) is
 * not offered for another, one for volumes not for a single plane (`@mikro/n_space_axes`).
 * A run with further arguments opens the assign form with these two filled in.
 */
export const AtlasRegistrationActions = ({
  dataset,
  atlas,
  onDone,
}: {
  dataset: string;
  atlas: string;
  onDone: () => void;
}) => {
  const { data, error } = useAtlasRegistrationPairQuery({ variables: { dataset, atlas } });
  const pair = data && data.arrayDataset.id === dataset && data.atlas.id === atlas ? data : undefined;
  const objects = useMemo(
    () =>
      pair
        ? [
            structure("@mikro/arraydataset", pair.arrayDataset.id, {
              label: pair.arrayDataset.name,
              descriptors: descriptorsOf(pair.arrayDataset.descriptors),
            }),
          ]
        : [],
    [pair],
  );
  const partners = useMemo(
    () =>
      pair
        ? [structure("@mikro/atlas", pair.atlas.id, { label: pair.atlas.name, descriptors: descriptorsOf(pair.atlas.descriptors) })]
        : [],
    [pair],
  );

  if (error) return <ErrorNote error={error} />;
  if (!pair) return <p className="text-xs text-muted-foreground">Looking for functions…</p>;
  return (
    <FloatRunMenu
      // A new pair is a new menu: its search and run state belong to the old one.
      key={`${dataset}:${atlas}`}
      objects={objects}
      partners={partners}
      sections={REGISTRATION_SECTIONS}
      line={<span className="text-xs text-muted-foreground">Run in {pair.atlas.name}</span>}
      searchPlaceholder={`Register in ${pair.atlas.name} with…`}
      emptyText={`No function registers data in ${pair.atlas.name} yet`}
      autoFocus={false}
      onDone={onDone}
    />
  );
};
