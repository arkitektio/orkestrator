import { MikroInstrument, MikroSetup } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import type { InstrumentUseFragment } from "@/mikro/api/graphql";
import { X } from "lucide-react";
import { None, When } from "../knowledge/parts";
import { type Column, RegistryTable } from "../knowledge/RegistryTable";
import { instrumentTitle, modalityLabel } from "./instrumentFacts";

/** When it was used, by its data: a day, or from one to another. */
export const Used = ({ first, last }: { first?: string | null; last?: string | null }) => {
  if (!first && !last) return <None />;
  const sameDay = first && last && new Date(first).toDateString() === new Date(last).toDateString();
  return (
    <span className="whitespace-nowrap">
      <When at={first ?? last} />
      {first && last && !sameDay && (
        <>
          <span className="text-muted-foreground"> – </span>
          <When at={last} />
        </>
      )}
    </span>
  );
};

/** Instruments under a part or a setup. `onTakeOut`: they are the setup's own, and can leave it. */
export const InstrumentUses = ({
  instruments,
  onTakeOut,
}: {
  instruments: readonly InstrumentUseFragment[];
  onTakeOut?: (instrument: InstrumentUseFragment) => void;
}) => {
  const columns: (Column<InstrumentUseFragment> | false)[] = [
    {
      key: "name",
      header: "Instrument",
      cell: (instrument) => (
        <MikroInstrument.Smart object={instrument}>
          <MikroInstrument.DetailLink object={instrument} className="font-medium hover:underline">
            {instrumentTitle(instrument)}
          </MikroInstrument.DetailLink>
        </MikroInstrument.Smart>
      ),
    },
    { key: "sort", header: "Sort", cell: (instrument) => modalityLabel(instrument.modality) ?? <None /> },
    !onTakeOut && {
      key: "setup",
      header: "Setup",
      cell: ({ setup }) =>
        setup ? (
          <MikroSetup.DetailLink object={setup} className="hover:underline">
            {setup.name}
          </MikroSetup.DetailLink>
        ) : (
          <None />
        ),
    },
    { key: "used", header: "Used", className: "w-52", cell: ({ firstUsed, lastUsed }) => <Used first={firstUsed} last={lastUsed} /> },
    {
      key: "datasets",
      header: "Datasets",
      className: "w-20",
      cell: (instrument) => <span className="tabular-nums">{instrument.datasetCount.toLocaleString()}</span>,
    },
    !!onTakeOut && {
      key: "out",
      header: "",
      className: "w-10",
      cell: (instrument) => (
        <Button
          variant="ghost"
          size="icon"
          className="size-6 opacity-40 hover:opacity-100 focus-visible:opacity-100"
          title="Take out of this setup"
          aria-label={`Take ${instrumentTitle(instrument)} out of this setup`}
          onClick={() => onTakeOut(instrument)}
        >
          <X className="size-3.5" />
        </Button>
      ),
    },
  ];
  return <RegistryTable rows={instruments} rowKey={(instrument) => instrument.id} empty="No instrument." columns={columns.filter((one) => one !== false)} />;
};
