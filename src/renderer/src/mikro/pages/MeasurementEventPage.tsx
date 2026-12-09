import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroMeasurementEvent, MikroProtocol } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { useGetMeasurementEventQuery } from "../api/graphql";
import { dayLabel, formatParameters } from "../components/entity/entityFacts";
import { measurementName } from "../components/entity/Measurements";
import { documentOf, ProcedureView, VersionNote } from "../components/entity/ProtocolDocument";
import { mentionedFromProtocol } from "../components/protocol/roleMentions";
import { mentionedFromParameters } from "../components/protocol/parameterMentions";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Panel, statusOf, StatusChip, When, who } from "../components/knowledge/parts";
import { MentionTable } from "../components/knowledge/tables";
import { MIKRO_HELP } from "../help";

export const MeasurementEventPage = asDetailQueryRoute(useGetMeasurementEventQuery, ({ data }) => {
  const measurement = data.measurementEvent;
  const { openDialog } = useDialog();
  const { protocol, protocolVersion: version } = measurement;
  const status = statusOf(measurement);
  const correction = measurement.supersededBy[0];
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
      actions={<MikroMeasurementEvent.Actions object={measurement} />}
      pageActions={
        status === "current" ? (
          <>
            <Button variant="outline" size="sm" onClick={() => openDialog("recordmeasurement", { supersedes: measurement.id }, { size: "large" })}>
              Correct
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDialog("retractmeasurement", { measurement: measurement.id, start: measurement.start }, { size: "small" })}
            >
              Retract
            </Button>
          </>
        ) : undefined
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
              ["Corrects", measurement.supersedes && <MikroMeasurementEvent.DetailLink key="supersedes" object={measurement.supersedes} className="text-foreground hover:underline">record of {dayLabel(measurement.supersedes.start)}</MikroMeasurementEvent.DetailLink>],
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
          trail={
            <>
              <MikroMeasurementEvent.ListLink className="hover:text-foreground hover:underline">Measurements</MikroMeasurementEvent.ListLink>
              {protocol && (
                <>
                  <ChevronRight className="h-3 w-3" />
                  <MikroProtocol.DetailLink object={protocol} className="hover:text-foreground hover:underline">
                    {protocol.name}
                  </MikroProtocol.DetailLink>
                </>
              )}
            </>
          }
          chips={
            <>
              <StatusChip status={status} />
              {protocol && version && <VersionNote followed={version.number} current={protocol.version.number} />}
            </>
          }
          meta={
            <>
              Acquired <When at={measurement.start} time />
            </>
          }
        />
        {status !== "current" && (
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            {status === "retraction" && "This record withdraws the measurement it supersedes."}
            {correction && (
              <>
                {correction.retracts ? "This measurement was retracted." : "This record was corrected; its data reads the newer one."}{" "}
                <MikroMeasurementEvent.DetailLink object={correction} className="font-medium underline">
                  See the newer record
                </MikroMeasurementEvent.DetailLink>
              </>
            )}
          </div>
        )}
        {!measurement.retracts && (
          <Panel title="Data" count={measurement.measured.length} flush>
            <MentionTable rows={measurement.measured} showMeasurement={false} empty="No data linked." />
          </Panel>
        )}
        {steps && (
          <Panel title={`Steps followed${version ? ` · v${version.number}` : ""}`} flush>
            <ProcedureView value={steps} media={version?.media} roles={mentioned} parameters={noted} className="px-8 py-6 [&_li]:my-1" />
          </Panel>
        )}
      </PageBody>
    </MikroMeasurementEvent.ModelPage>
  );
});

export default MeasurementEventPage;
