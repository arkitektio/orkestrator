import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroFile, MikroPart, MikroSetup } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { cn } from "@/core/util/utils";
import { FileText, Wrench } from "lucide-react";
import { useMemo } from "react";
import { type PartRefFragment, useGetPartQuery } from "../api/graphql";
import { PartDatasets } from "../components/instrument/AcquiredDatasets";
import { InstrumentUses } from "../components/instrument/InstrumentUses";
import { kindLabel, partMake } from "../components/instrument/instrumentFacts";
import { drawnCurves } from "../components/instrument/opticalCurves";
import { OpticsPlot } from "../components/instrument/OpticsPlot";
import { nominalFacts, partTitle, SCOPE } from "../components/instrument/partFacts";
import { PartTile } from "../components/instrument/PartTile";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, PropertyGrid, When } from "../components/knowledge/parts";
import { prescription } from "../components/lightpath/lightPathModel";
import { isThere, stayText, thereFirst } from "../components/schedule/setupHardware";
import { MIKRO_HELP } from "../help";

const PartLink = ({ part }: { part: PartRefFragment }) => (
  <MikroPart.DetailLink object={part} className="text-foreground hover:underline">
    {partTitle(part)}
  </MikroPart.DetailLink>
);

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * One piece of hardware (or a product, or a design): what it is, what it does
 * to light, the instruments that have it and what was acquired with it.
 */
export const PartPage = asDetailQueryRoute(useGetPartQuery, ({ data }) => {
  const part = data.part;
  const title = partTitle(part);
  const make = partMake(part);
  const { openDialog } = useDialog();
  const facts = useMemo(() => {
    const surfaces = prescription(part.optics?.surfaces ?? []);
    return [...nominalFacts(part.nominal), ...(surfaces ? [{ label: "prescription", value: surfaces }] : [])];
  }, [part]);
  const hasCurves = drawnCurves(part.optics).length > 0;

  return (
    <MikroPart.ModelPage
      object={part}
      title={title}
      help={MIKRO_HELP.part}
      crumbs={{ [part.id]: title }}
      actions={<MikroPart.Actions object={part} />}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<Wrench className="h-4 w-4" />} onClick={() => openDialog("putinsetup", { parts: [part.id] })}>
            Put in Setup
          </PageAction>
          <MikroPart.ObjectButton alwaysShow object={part} />
        </>
      }
    >
      <PageBody>
        <ObjectHeader
          tile={<PartTile kind={part.kind} />}
          title={title}
          chips={
            <>
              <Chip>{kindLabel(part.kind)}</Chip>
              {make && make !== title && <Chip>{make}</Chip>}
              {part.scope && <Chip title={SCOPE[part.scope].hint}>{SCOPE[part.scope].label}</Chip>}
              {part.serialNumber && <IdChip value={part.serialNumber} label={`no. ${part.serialNumber}`} />}
            </>
          }
          meta={
            <>
              First seen <When at={part.createdAt} />
              {part.app && ` · described by ${part.app}${part.release ? ` ${part.release}` : ""}`}
              {part.alias && (
                <>
                  {" · merged into "}
                  <PartLink part={part.alias} />
                </>
              )}
              {part.aliases.length > 0 && (
                <>
                  {" · also known as "}
                  {part.aliases.map((alias, index) => (
                    <span key={alias.id}>
                      {index > 0 && ", "}
                      <PartLink part={alias} />
                    </span>
                  ))}
                </>
              )}
            </>
          }
        />

        {facts.length > 0 && (
          <Panel title="What it is">
            <PropertyGrid columns={3} rows={facts.map(({ label, value }) => [label, capitalized(value)])} />
          </Panel>
        )}

        {hasCurves && (
          <Panel title="Spectrum">
            <OpticsPlot optics={part.optics} />
          </Panel>
        )}

        {part.instruments.length > 0 && (
          <Panel title="Instruments with it" count={part.instruments.length} flush>
            <InstrumentUses instruments={part.instruments} />
          </Panel>
        )}

        {part.setups.length > 0 && (
          <Panel title="Setups it was put on" count={part.setups.length} flush>
            <div className="divide-y divide-border/50">
              {thereFirst(part.setups).map((stay) => (
                <MikroSetup.Smart key={stay.id} object={stay.setup}>
                  <div className={cn("flex min-w-0 items-center gap-2 px-3 py-1.5 text-sm", !isThere(stay) && "opacity-60")}>
                    <MikroSetup.DetailLink object={stay.setup} className="min-w-0 flex-1 truncate font-medium hover:underline">
                      {stay.setup.name}
                    </MikroSetup.DetailLink>
                    <span className="shrink-0 text-xs text-muted-foreground">{stayText(stay)}</span>
                  </div>
                </MikroSetup.Smart>
              ))}
            </div>
          </Panel>
        )}

        {part.files.length > 0 && (
          <Panel title="Drawings and datasheets" count={part.files.length} flush>
            <div className="divide-y divide-border/50">
              {part.files.map((file) => (
                <MikroFile.Smart key={file.id} object={file}>
                  <MikroFile.DetailLink object={file} className="flex items-center gap-2 px-3 py-1.5 text-sm hover:underline">
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{file.name}</span>
                  </MikroFile.DetailLink>
                </MikroFile.Smart>
              ))}
            </div>
          </Panel>
        )}

        <PartDatasets part={part} />
      </PageBody>
    </MikroPart.ModelPage>
  );
});

export default PartPage;
