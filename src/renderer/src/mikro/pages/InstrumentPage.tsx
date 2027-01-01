import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroInstrument, MikroPart, MikroSetup } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { Pencil, Wrench } from "lucide-react";
import { useMemo } from "react";
import { type DetailInstrumentFragment, useGetInstrumentQuery } from "../api/graphql";
import { InstrumentDatasets } from "../components/instrument/AcquiredDatasets";
import { hardwareLines, oneAtATime } from "../components/instrument/hardware";
import { elementsOf, instrumentTitle, inventory, kindLabel, modalityLabel } from "../components/instrument/instrumentFacts";
import { Used } from "../components/instrument/InstrumentUses";
import { PartIcon, PartTile } from "../components/instrument/PartTile";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, None, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { GraphLightPathSpoke } from "../components/lightpath/LightPathSpoke";
import { hardwareDrawings } from "../components/recorded/drawingAt";
import { RecordedDrawings } from "../components/recorded/RecordedDrawing";
import { MIKRO_HELP } from "../help";

/**
 * The instrument itself, with everything light (or a beam) can take: not how it
 * was set for one acquisition. Nothing when nobody said what goes where.
 */
const Drawn = ({ instrument, title }: { instrument: DetailInstrumentFragment; title: string }) => {
  const drawings = useMemo(() => hardwareDrawings(instrument), [instrument]);
  const isLight = drawings.length === 0 || drawings.every(({ kind }) => kind === "light");
  if (drawings.length === 0 && instrument.graph.elements.length === 0) return null;
  return (
    <Panel title={isLight ? "Light path" : "How it is built"}>
      <div className="mx-auto w-full max-w-4xl text-xs">
        {drawings.length > 0 ? (
          <RecordedDrawings drawings={drawings} title={title} />
        ) : (
          // Named by states: its light path is its graph.
          <GraphLightPathSpoke graph={instrument.graph} parts={instrument.parts} assets={instrument.assets} title={title} />
        )}
      </div>
    </Panel>
  );
};

export const InstrumentPage = asDetailQueryRoute(useGetInstrumentQuery, ({ data }) => {
  const instrument = data.instrument;
  const title = instrumentTitle(instrument);
  const { openDialog } = useDialog();
  const lines = useMemo(() => hardwareLines(instrument), [instrument]);
  const choices = useMemo(() => oneAtATime(instrument), [instrument]);
  const sort = modalityLabel(instrument.modality);
  const putInSetup = () => openDialog("putinsetup", { instruments: [instrument.id] });

  return (
    <MikroInstrument.ModelPage
      object={instrument}
      title={title}
      help={MIKRO_HELP.instrument}
      crumbs={{ [instrument.id]: title }}
      actions={<MikroInstrument.Actions object={instrument} />}
      pageActions={
        <>
          <PageAction size="sm" icon={<Pencil className="h-4 w-4" />} onClick={() => openDialog("nameinstrument", { instrument: instrument.id })}>
            {instrument.name ? "Rename" : "Name"}
          </PageAction>
          <PageAction alwaysShow size="sm" icon={<Wrench className="h-4 w-4" />} onClick={putInSetup}>
            {instrument.setup ? "Change Setup" : "Put in Setup"}
          </PageAction>
          <MikroInstrument.ObjectButton alwaysShow object={instrument} />
        </>
      }
    >
      <PageBody>
        <ObjectHeader
          tile={<PartTile kind="BODY" />}
          title={title}
          chips={
            <>
              {instrument.setup && (
                <MikroSetup.DetailLink object={instrument.setup}>
                  <Chip className="border-primary/30 bg-primary/10 text-foreground hover:bg-primary/15" title="The setup it is a revision of">
                    <Wrench className="size-3" />
                    {instrument.setup.name}
                  </Chip>
                </MikroSetup.DetailLink>
              )}
              {sort && <Chip>{sort}</Chip>}
              {inventory(elementsOf(instrument)).map((entry) => (
                <Chip key={entry.kind}>
                  {entry.label}
                  {entry.count > 1 && ` × ${entry.count}`}
                </Chip>
              ))}
              <IdChip value={instrument.ref} label={instrument.ref.slice(0, 15)} />
            </>
          }
          meta={
            instrument.firstUsed || instrument.lastUsed ? (
              <>
                Used <Used first={instrument.firstUsed} last={instrument.lastUsed} />
              </>
            ) : (
              <>
                First stored <When at={instrument.createdAt} />
              </>
            )
          }
        />

        <Drawn instrument={instrument} title={title} />

        {lines.length > 0 && (
          <Panel title="Parts" count={lines.length} flush>
            <RegistryTable
              rows={lines}
              rowKey={(line) => line.key}
              empty="No part recorded."
              columns={[
                {
                  key: "name",
                  header: "Part",
                  cell: ({ part, name, kind, where }) => {
                    const label = (
                      <span className="inline-flex items-center gap-2">
                        <PartIcon kind={kind} />
                        <span className="font-medium">{name}</span>
                      </span>
                    );
                    return (
                      <>
                        {part ? (
                          <MikroPart.Smart object={part}>
                            <MikroPart.DetailLink object={part} className="hover:underline">
                              {label}
                            </MikroPart.DetailLink>
                          </MikroPart.Smart>
                        ) : (
                          label
                        )}
                        {where && <div className="pl-5.5 text-xs text-muted-foreground">{where}</div>}
                      </>
                    );
                  },
                },
                { key: "kind", header: "Kind", className: "w-32", cell: ({ kind }) => <span className="text-muted-foreground">{kindLabel(kind)}</span> },
                { key: "make", header: "Make", cell: ({ make }) => make ?? <None /> },
                {
                  key: "facts",
                  header: "Known of it",
                  cell: ({ facts }) =>
                    facts.length > 0 ? (
                      <span className="text-xs text-muted-foreground">{facts.map(({ label, value }) => `${label} ${value}`).join(" · ")}</span>
                    ) : (
                      <None />
                    ),
                },
                {
                  key: "serial",
                  header: "Serial no.",
                  className: "w-28",
                  cell: ({ serialNumber }) => (serialNumber ? <span className="font-mono text-xs">{serialNumber}</span> : <None />),
                },
              ]}
            />
          </Panel>
        )}

        {choices.length > 0 && (
          <Panel title="One at a time" count={choices.length}>
            <div className="flex flex-col gap-3">
              {choices.map((group, index) => (
                <div key={`${group.name}:${index}`} className="min-w-0">
                  <div className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">{group.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {group.choices.map((choice) => (
                      <Chip key={choice}>{choice}</Chip>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        )}

        <InstrumentDatasets instrument={instrument} />
      </PageBody>
    </MikroInstrument.ModelPage>
  );
});

export default InstrumentPage;
