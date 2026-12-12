import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEvent } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { type DetailEventFragment, EntityGraphRootKind, EventCategory, useGetEventQuery } from "../api/graphql";
import { EntityGraphButton } from "../components/entitygraph/EntityGraphButton";
import { dayLabel } from "../components/entity/entityFacts";
import { EventHistory } from "../components/entity/EventHistory";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Panel, When, who } from "../components/knowledge/parts";
import { MIKRO_HELP } from "../help";
import { MeasurementEventPage } from "./MeasurementEventPage";
import { ParticipantTable, ProcedureEventPage } from "./ProcedureEventPage";

/** An occurrence: what happened to its participants, done by no one (a birth, a death). */
const OccurrenceEventPage = ({ event }: { event: DetailEventFragment }) => {
  const { openDialog } = useDialog();
  const name = event.name ?? "Occurrence";
  const title = `${name}, ${dayLabel(event.start)}`;
  return (
    <MikroEvent.ModelPage
      object={{ ...event, name: title }}
      title={title}
      help={MIKRO_HELP.event}
      crumbs={{ [event.id]: title }}
      actions={<MikroEvent.Actions object={event} />}
      pageActions={
        <>
          <EntityGraphButton kind={EntityGraphRootKind.Event} id={event.id} />
          <Button variant="outline" size="sm" onClick={() => openDialog("recordoccurrence", { event: event.id }, { size: "large" })}>
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openDialog("changeeventtime", { event: event.id, revision: event.revision, start: event.start, end: event.end }, { size: "small" })}
          >
            Change time
          </Button>
          <Button variant="outline" size="sm" onClick={() => openDialog("deleteevent", { event: event.id }, { size: "small" })}>
            Delete
          </Button>
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={title}
            description={event.note}
            rows={[
              ["Happened", <When key="start" at={event.start} time />],
              ["Until", event.end && <When key="end" at={event.end} time />],
              ["Revision", event.revision],
              ["Recorded", <span key="recorded"><When at={event.createdAt} />{event.creator && <> by {who(event.creator)}</>}</span>],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="EventDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={OBJECT_ICON.event} size="lg" />}
          title={name}
          meta={
            <>
              Happened <When at={event.start} time />
            </>
          }
        />
        <Panel title="Participants" count={event.participants.length} flush>
          <ParticipantTable participants={event.participants} specs={[]} />
        </Panel>
        <EventHistory versions={event.versions} participants={event.participantChanges} />
      </PageBody>
    </MikroEvent.ModelPage>
  );
};

export const EventPage = asDetailQueryRoute(useGetEventQuery, ({ data }) => {
  const event = data.event;
  if (event.category === EventCategory.Measurement) return <MeasurementEventPage event={event} />;
  if (event.category === EventCategory.Procedure && event.protocol && event.protocolVersion)
    return <ProcedureEventPage event={event} protocol={event.protocol} version={event.protocolVersion} />;
  return <OccurrenceEventPage event={event} />;
});

export default EventPage;
