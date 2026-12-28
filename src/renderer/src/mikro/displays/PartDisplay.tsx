import { DisplayLine, DisplayLinePlaceholder } from "@/core/smart/display/DisplayLine";
import type { DisplayWidgetProps } from "@/core/smart/display/registry";
import { useGetPartSummaryQuery } from "../api/graphql";
import { kindLabel, partMake } from "../components/instrument/instrumentFacts";
import { partTitle } from "../components/instrument/partFacts";
import { partIcon } from "../components/instrument/PartTile";

/** A part on one line: what it is called, its kind and its make. */
export const PartDisplay = (props: DisplayWidgetProps) => {
  const { data } = useGetPartSummaryQuery({ variables: { id: props.id } });
  const part = data?.part;
  if (!part) return <DisplayLinePlaceholder {...props} />;
  const title = partTitle(part);
  const make = partMake(part);
  return <DisplayLine {...props} icon={partIcon(part.kind)} title={title} meta={[kindLabel(part.kind), make !== title && make]} />;
};
