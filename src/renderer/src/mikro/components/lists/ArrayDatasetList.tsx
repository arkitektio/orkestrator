import { createList } from "@/core/layout/createList";
import { MikroArrayDataset } from "@/core/linkers";
import type { ComponentProps } from "react";
import { useGetArrayDatasetsQuery, useGetMeasuredArrayDatasetsQuery } from "../../api/graphql";
import ArrayDatasetCard from "../cards/ArrayDatasetCard";

/**
 * On the shared factory rather than a hand-rolled ListRender, because the filter
 * bar needs what it provides: ordering, an offset reset when the filters change,
 * and an empty state.
 *
 * `autoHide: false` matters here — the factory's default is to render nothing
 * when a list comes back empty, which for a filtered page looks like the page
 * failed rather than like the filters excluded everything.
 *
 * `minItemWidth` because the card is a picture with a spec readout over it: the
 * grid's default ladder would pack it into a column too narrow to read either.
 */
const Plain = createList({
  useHook: useGetArrayDatasetsQuery,
  dataKey: "arrayDatasets",
  ItemComponent: ArrayDatasetCard,
  title: "Array Datasets",
  smart: MikroArrayDataset,
  defaultLimit: 30,
  minItemWidth: 260,
  autoHide: false,
  emptyTitle: "No array datasets found",
  emptyDescription: "Nothing matches these filters.",
});

/** The same list over `measuredArrayDatasets`: the entity app's filter, asking what the data is about. */
const Measured = createList({
  useHook: useGetMeasuredArrayDatasetsQuery,
  dataKey: "measuredArrayDatasets",
  ItemComponent: ArrayDatasetCard,
  title: "Array Datasets",
  smart: MikroArrayDataset,
  defaultLimit: 30,
  minItemWidth: 260,
  autoHide: false,
  emptyTitle: "No array datasets found",
  emptyDescription: "Nothing matches these filters.",
});

type Props = ComponentProps<typeof Measured>;

/**
 * `arrayDatasets` unless the filters ask about the sample or a channel: those live on
 * `measuredArrayDatasets` (mikro's entity app owns them; core's filter knows nothing of
 * entities). Everything else reads the same on both.
 */
const ArrayDatasetList = (props: Props) =>
  props.filters?.about || props.filters?.channel ? <Measured {...props} /> : <Plain {...props} />;

export default ArrayDatasetList;
