import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Button } from "@/core/ui/button";
import { MikroInstrument } from "@/core/linkers";
import { Microscope, Pencil } from "lucide-react";
import { useGetInstrumentQuery } from "../api/graphql";
import { InstrumentDatasets } from "../components/instrument/InstrumentDatasets";
import { instrumentTitle, inventory, partMake } from "../components/instrument/instrumentFacts";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, None, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { KIND_LABEL, elementDetails } from "../components/lightpath/lightPathModel";
import { LightPathSpoke } from "../components/lightpath/LightPathSpoke";
import { ElementKind } from "../api/graphql";
import { MIKRO_HELP } from "../help";

const InstrumentTile = () => (
  <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/40">
    <Microscope className="size-6 text-muted-foreground" />
  </div>
);

export const InstrumentPage = asDetailQueryRoute(useGetInstrumentQuery, ({ data }) => {
  const instrument = data.instrument;
  const title = instrumentTitle(instrument);
  const { openDialog } = useDialog();
  // The sample is where the light goes, not something the instrument has.
  const parts = instrument.graph.elements.filter((element) => element.kind !== ElementKind.Sample);
  const labelOf = new Map(instrument.graph.elements.map((element) => [element.id, element.label || KIND_LABEL[element.kind]]));
  const groups = instrument.graph.groups.filter((group) => group.elements.length > 0);

  return (
    <MikroInstrument.ModelPage
      object={instrument}
      title={title}
      help={MIKRO_HELP.instrument}
      actions={<MikroInstrument.Actions object={instrument} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={() => openDialog("nameinstrument", { instrument: instrument.id })}>
            <Pencil className="mr-1 h-3 w-3" /> {instrument.name ? "Rename" : "Name"}
          </Button>
          <MikroInstrument.ObjectButton alwaysShow object={instrument} />
        </>
      }
    >
      <PageBody>
        <ObjectHeader
          tile={<InstrumentTile />}
          title={title}
          trail={
            <MikroInstrument.ListLink className="hover:text-foreground hover:underline">
              Instruments
            </MikroInstrument.ListLink>
          }
          chips={
            <>
              {inventory(instrument.graph.elements).map((entry) => (
                <Chip key={entry.kind}>
                  {entry.label}
                  {entry.count > 1 && ` × ${entry.count}`}
                </Chip>
              ))}
              <IdChip value={instrument.ref} />
            </>
          }
          meta={
            <>
              First stored <When at={instrument.createdAt} />
            </>
          }
        />

        <Panel title="Light path">
          {/* Every element it has and every edge light can take: the instrument
              itself, not how it was set for one acquisition. */}
          <div className="mx-auto w-full max-w-3xl">
            <LightPathSpoke graph={instrument.graph} assets={instrument.assets} title={title} />
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Panel title="Parts" count={parts.length} flush>
            <RegistryTable
              rows={parts}
              rowKey={(element) => element.id}
              empty="No part recorded."
              columns={[
                {
                  key: "name",
                  header: "Part",
                  cell: (element) => <span className="font-medium">{element.label || KIND_LABEL[element.kind]}</span>,
                },
                { key: "kind", header: "Kind", className: "w-32", cell: (element) => <Chip>{KIND_LABEL[element.kind]}</Chip> },
                { key: "make", header: "Make", cell: (element) => partMake(element) ?? <None /> },
                {
                  key: "details",
                  header: "Recorded",
                  cell: (element) => {
                    // Maker and model have their own column.
                    const details = elementDetails(element).filter(
                      (detail) => detail.label !== "Manufacturer" && detail.label !== "Model",
                    );
                    if (details.length === 0) return <None />;
                    return (
                      <span className="text-xs text-muted-foreground">
                        {details.map((detail) => `${detail.label} ${detail.value}`).join(" · ")}
                      </span>
                    );
                  },
                },
              ]}
            />
          </Panel>

          {/* Beside the parts when it has groups, else the column stays empty. */}
          {groups.length > 0 && (
            <div className="grid content-start gap-4">
              <Panel title="One at a time" count={groups.length}>
                <div className="flex flex-col gap-3">
                  {groups.map((group) => (
                    <div key={group.name} className="min-w-0">
                      <div className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
                        {group.name}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {group.elements.map((id) => (
                          <Chip key={id}>{labelOf.get(id) ?? id}</Chip>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}
        </div>

        <InstrumentDatasets instrument={instrument} />
      </PageBody>
    </MikroInstrument.ModelPage>
  );
});

export default InstrumentPage;
