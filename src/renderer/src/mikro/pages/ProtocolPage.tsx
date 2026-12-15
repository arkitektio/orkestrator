import { useDialog } from "@/core/dialogs/registry";
import { useNavigate } from "react-router-dom";
import { editProtocolLink } from "../components/protocol/links";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroProtocol } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { CARD_FRAME_GRID } from "@/core/ui/card-frame";
import { PageAction } from "@/core/ui/page-action";
import { CalendarPlus, Pencil, PlusIcon } from "lucide-react";
import { useMemo } from "react";
import { EventCategory, Ordering, PlanStatus, useGetEventsQuery, useGetPlannedEventsQuery, useGetProtocolQuery } from "../api/graphql";
import { PlanList } from "../components/schedule/PlanList";
import { minutesText } from "../components/schedule/scheduleTime";
import { EventCard } from "../components/cards/KnowledgeCards";
import { ProtocolDocument, ProtocolSheet } from "../components/entity/ProtocolDocument";
import { InfoRail } from "../components/knowledge/InfoRail";
import { PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, None, Panel, When, who } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { EventTable } from "../components/knowledge/tables";
import { ParticipantsRail } from "../components/protocol/ParticipantsRail";
import { MIKRO_HELP } from "../help";

const Runs = ({ protocol }: { protocol: string }) => {
  const { openDialog } = useDialog();
  // Done by it in a table; measurements that followed it as cards.
  const events = useGetEventsQuery({ variables: { filters: { protocol, category: [EventCategory.Procedure] }, pagination: { limit: 500 } } });
  const measurements = useGetEventsQuery({ variables: { filters: { protocol, category: [EventCategory.Measurement] }, pagination: { limit: 200 } } });
  const done = events.data?.events;
  const shown = measurements.data?.events ?? [];
  return (
    <>
      <Panel
        title="Events"
        count={done?.length}
        flush
        actions={
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => openDialog("recordevent", { protocol }, { size: "large" })}>
            <PlusIcon className="mr-1 h-3 w-3" /> Record Event
          </Button>
        }
      >
        <EventTable loading={events.loading} rows={done} />
      </Panel>
      {shown.length > 0 && (
        <Panel title="Measurements" count={shown.length}>
          <div className={CARD_FRAME_GRID}>
            {shown.map((measurement) => (
              <EventCard key={measurement.id} item={measurement} />
            ))}
          </div>
        </Panel>
      )}
    </>
  );
};

/** What is still planned of it, soonest first; nothing when there is none. */
const Planned = ({ protocol }: { protocol: string }) => {
  const from = useMemo(() => new Date().toISOString(), []);
  const { data } = useGetPlannedEventsQuery({
    variables: { filters: { protocols: [protocol], status: [PlanStatus.Planned], from_: from }, ordering: [{ start: Ordering.Asc }], pagination: { limit: 50 } },
  });
  const plans = data?.plannedEvents ?? [];
  if (!plans.length) return null;
  return (
    <Panel title="Planned" count={plans.length} flush>
      <PlanList plans={plans} />
    </Panel>
  );
};

export const ProtocolPage = asDetailQueryRoute(useGetProtocolQuery, ({ data }) => {
  const protocol = data.protocol;
  const { openDialog } = useDialog();
  const latest = protocol.versions[0];
  const navigate = useNavigate();
  const edit = () => navigate(editProtocolLink(protocol.id));

  return (
    <MikroProtocol.ModelPage
      object={protocol}
      title={protocol.name}
      help={MIKRO_HELP.protocol}
      crumbs={{ [protocol.id]: protocol.name }}
      actions={<MikroProtocol.Actions object={protocol} />}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<Pencil className="h-4 w-4" />} onClick={edit}>
            Edit
          </PageAction>
          <PageAction size="sm" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => openDialog("planevent", { protocol: protocol.id }, { size: "large" })}>
            Plan
          </PageAction>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() => openDialog("recordevent", { protocol: protocol.id }, { size: "large" })}
          >
            Record Event
          </PageAction>
          <MikroProtocol.ObjectButton alwaysShow object={protocol} />
        </>
      }
      additionalSidebars={[
        <Sidebars.Tab key="participants" label="Participants">
          <ParticipantsRail protocol={protocol} onEdit={edit} />
        </Sidebars.Tab>,
        <Sidebars.Tab key="info" label="Info">
          <InfoRail
            title={protocol.name}
            description={protocol.document ? protocol.description : null}
            rows={[
              ["Version", `v${protocol.version.number}`],
              ["Last edited", latest && latest.number > 1 && <span key="edited"><When at={latest.date} />{latest.user && <> by {who(latest.user)}</>}</span>],
              ["Takes", protocol.durationMinutes != null && minutesText(protocol.durationMinutes)],
              [
                "Runs on",
                protocol.setupNeed &&
                  ([...protocol.setupNeed.setups.map((setup) => setup.name), ...protocol.setupNeed.categories.map((category) => `any ${category}`)].join(", ") || "any setup"),
              ],
              ["Performed by", protocol.action && <span key="action" className="font-mono">{protocol.action}</span>],
              ["Made", <span key="made"><When at={protocol.createdAt} />{protocol.creator && <> by {who(protocol.creator)}</>}</span>],
            ]}
          >
            <div className="flex flex-col gap-1">
              <div className="text-xs font-semibold">Versions</div>
              <div className="overflow-hidden rounded-lg border border-border/50">
                <RegistryTable
                  rows={protocol.versions}
                  rowKey={(version) => version.id}
                  empty="No versions."
                  columns={[
                    { key: "number", header: "", className: "w-12", cell: (version) => <Chip>v{version.number}</Chip> },
                    { key: "change", header: "Change", cell: (version) => version.change ?? (version.number === 1 ? "Made" : <None />) },
                    { key: "date", header: "When", cell: (version) => <When at={version.date} /> },
                  ]}
                />
              </div>
              <p className="text-xs text-muted-foreground">Each event keeps the version it followed.</p>
            </div>
          </InfoRail>
        </Sidebars.Tab>,
      ]}
      defaultSidebar="Participants"
      sidebarKey="ProtocolDetail"
    >
      <PageBody>
        {/* The steps are the protocol: its name is their title (their first block), who takes part and what is noted are named in them, and listed at the side. */}
        <ProtocolSheet>
          <ProtocolDocument protocol={protocol} />
        </ProtocolSheet>
        <Planned protocol={protocol.id} />
        <Runs protocol={protocol.id} />
      </PageBody>
    </MikroProtocol.ModelPage>
  );
});

export default ProtocolPage;
