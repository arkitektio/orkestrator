import { MikroInstrument } from "@/core/linkers";
import { DisplayWidgetProps } from "@/core/smart/display/registry";
import { useGetInstrumentSummaryQuery } from "../api/graphql";
import { OBJECTIVES, elementsOf, instrumentTitle, partCount, partNames } from "../components/instrument/instrumentFacts";

/** An instrument on one line: its short ref, then its objectives, or how many parts it has. */
export const InstrumentDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetInstrumentSummaryQuery({ variables: { id } });
  const instrument = data?.instrument;
  if (!instrument) return <div className="text-xs text-muted-foreground">Instrument not found</div>;
  const elements = elementsOf(instrument);
  const objectives = partNames(elements, OBJECTIVES);
  return (
    <MikroInstrument.DetailLink object={instrument} className="flex min-w-0 items-center gap-2">
      <span className="truncate text-sm font-medium">{instrumentTitle(instrument)}</span>
      <span className="shrink-0 text-xs text-muted-foreground">
        {objectives.length > 0 ? objectives.join(", ") : `${partCount(elements)} parts`}
      </span>
    </MikroInstrument.DetailLink>
  );
};
