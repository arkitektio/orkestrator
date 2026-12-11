import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroMeasurementEvent, MikroProtocol } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { useMemo } from "react";
import { useGetMeasurementEventQuery } from "../api/graphql";
import { dayLabel, formatParameters } from "../components/entity/entityFacts";
import { EventHistory } from "../components/entity/EventHistory";
import { measurementName } from "../components/entity/Measurements";
import { documentOf, ProcedureView, VersionNote } from "../components/entity/ProtocolDocument";
import { mentionedFromProtocol } from "../components/protocol/roleMentions";
import { mentionedFromParameters } from "../components/protocol/parameterMentions";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Panel, When, who } from "../components/knowledge/parts";
import { MentionTable } from "../components/knowledge/tables";
import { MIKRO_HELP } from "../help";

export const MeasurementEventPage = asDetailQueryRoute(useGetMeasurementEventQuery, ({ data }) => {
  const measurement = data.measurementEvent;
  const { openDialog } = useDialog();
  const { protocol, protocolVersion: version } = measurement;
  const name = measurementName(measurement);
  const title = `${name}, ${dayLabel(measurement.start)}`;
  const steps = useMemo(() => documentOf(version), [version]);
  const mentioned = useMemo(() => mentionedFromProtocol(version?.roles ?? []), [version]);
  const noted = useMemo(() => mentionedFromParameters(version?.parameters ?? [], measurement.parameters), [version, measurement.parameters]);

  return (
    <MikroMeasurementEvent.ModelPage
      object={{ ...measurement, name: title }}
      title={title}
      help={MIKRO_HELP.measurementEvent}
      crumbs={{ [measurement.id]: title }}
      trail={protocol ? [{ to: MikroProtocol.linkBuilder(protocol.id), label: protocol.name }] : []}
      actions={<MikroMeasurementEvent.Actions object={measurement} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={() => openDialog("recordmeasurement", { measurement: measurement.id }, { size: "large" })}>
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openDialog(
                "changemeasurementtime",
                { measurement: measurement.id, revision: measurement.revision, start: measurement.start, end: measurement.end },
                { size: "small" },
              )
            }
          >
            Change time
          </Button>
          <Button variant="outline" size="sm" onClick={() => openDialog("deletemeasurement", { measurement: measurement.id }, { size: "small" })}>
            Delete
          </Button>
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={title}
            description={measurement.note}
            rows={[
              ["Protocol", protocol && <MikroProtocol.DetailLink key="protocol" object={protocol} className="text-foreground hover:underline">{protocol.name}</MikroProtocol.DetailLink>],
              ["Version followed", protocol && version && `v${version.number}${version.number !== protocol.version.number ? ` (now v${protocol.version.number})` : ""}`],
              ["Acquired", <When key="start" at={measurement.start} time />],
              ["Until", measurement.end && <When key="end" at={measurement.end} time />],
              ["Parameters", version && formatParameters(measurement.parameters, version.parameters)],
              ["Revision", measurement.revision],
              ["Recorded", <span key="recorded"><When at={measurement.createdAt} />{measurement.creator && <> by {who(measurement.creator)}</>}</span>],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="MeasurementEventDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={OBJECT_ICON.measurement} size="lg" />}
          title={name}
          chips={
            <>
              {protocol && version && <VersionNote followed={version.number} current={protocol.version.number} />}
            </>
          }
          meta={
            <>
              Acquired <When at={measurement.start} time />
            </>
          }
        />
        <Panel title="Data" count={measurement.measured.length} flush>
          <MentionTable rows={measurement.measured} showMeasurement={false} empty="No data linked." />
        </Panel>
        {steps && (
          <Panel title={`Steps followed${version ? ` · v${version.number}` : ""}`} flush>
            <ProcedureView value={steps} media={version?.media} roles={mentioned} parameters={noted} className="px-8 py-6 [&_li]:my-1" />
          </Panel>
        )}
        <EventHistory versions={measurement.versions} />
      </PageBody>
    </MikroMeasurementEvent.ModelPage>
  );
});

export default MeasurementEventPage;
