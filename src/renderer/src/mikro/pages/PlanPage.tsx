import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroEvent, MikroPlannedEvent, MikroProject, MikroProtocol, MikroSetup } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { CalendarClock, ClipboardCheck } from "lucide-react";
import { PlanStatus, useGetPlannedEventQuery } from "../api/graphql";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, Panel, PropertyGrid, When, who } from "../components/knowledge/parts";
import { PLAN_STATUS_LABEL, planName } from "../components/schedule/PlanList";
import { NeedsSetupFlag, PlanWarnings, planWarningCount } from "../components/schedule/PlanWarnings";
import { ScheduleStrip } from "../components/schedule/ScheduleStrip";
import { MINUTE_MS, minutesText, rangeText } from "../components/schedule/scheduleTime";
import { MIKRO_HELP } from "../help";

/**
 * One plan: when, on which setup, to whom; what it warns of; and its setup's
 * week around it. Recording its event does it.
 */
export const PlanPage = asDetailQueryRoute(useGetPlannedEventQuery, ({ data }) => {
  const plan = data.plannedEvent;
  const { openDialog } = useDialog();
  const name = planName(plan);
  const open = plan.status === PlanStatus.Planned;
  const change = () => openDialog("planevent", { plan: plan.id }, { size: "large" });
  const record = () =>
    plan.protocol &&
    openDialog(
      "recordevent",
      {
        protocol: plan.protocol.id,
        plan: plan.id,
        participants: plan.participants.flatMap((participant) => (participant.entity ? [{ entity: participant.entity.id, role: participant.role }] : [])),
        note: plan.note ?? undefined,
      },
      { size: "large" },
    );
  const start = new Date(plan.start);
  const end = plan.end ? new Date(plan.end) : new Date(start.getTime() + (plan.protocol?.durationMinutes ?? 60) * MINUTE_MS);
  const day = start.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <MikroPlannedEvent.ModelPage
      object={plan}
      title={name}
      help={MIKRO_HELP.plan}
      crumbs={{ [plan.id]: name }}
      actions={<MikroPlannedEvent.Actions object={plan} />}
      pageActions={
        <>
          {open && (
            <PageAction size="sm" icon={<CalendarClock className="h-4 w-4" />} onClick={change}>
              Change
            </PageAction>
          )}
          {open && plan.protocol && (
            <PageAction alwaysShow size="sm" icon={<ClipboardCheck className="h-4 w-4" />} onClick={record}>
              Record
            </PageAction>
          )}
          <MikroPlannedEvent.ObjectButton alwaysShow object={plan} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={name}
            description={plan.note}
            rows={[
              ["Status", PLAN_STATUS_LABEL[plan.status]],
              ["Why", plan.reason],
              ["Project", plan.project && <MikroProject.DetailLink key="project" object={plan.project} className="hover:underline">{plan.project.name}</MikroProject.DetailLink>],
              ["Who", who(plan.assignee)],
              ["Planned", <When key="made" at={plan.createdAt} />],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="PlanDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={OBJECT_ICON.protocol} size="lg" />}
          title={name}
          chips={
            <>
              <Chip>{PLAN_STATUS_LABEL[plan.status]}</Chip>
              {plan.overdue && <Chip className="border-destructive/30 text-destructive">Overdue</Chip>}
              {plan.needsSetup && <NeedsSetupFlag onClick={change} />}
            </>
          }
          meta={`${day}, ${rangeText(plan.start, plan.end ?? end)}${!plan.end && plan.protocol?.durationMinutes ? ` (${minutesText(plan.protocol.durationMinutes)})` : ""}`}
        />
        {planWarningCount(plan) > 0 && open && (
          <Panel title="Warnings">
            <PlanWarnings plan={plan} />
          </Panel>
        )}
        <PropertyGrid
          columns={3}
          rows={[
            ["Protocol", plan.protocol && <MikroProtocol.DetailLink key="protocol" object={plan.protocol} className="hover:underline">{plan.protocol.name}</MikroProtocol.DetailLink>],
            ["Setup", plan.setup && <MikroSetup.DetailLink key="setup" object={plan.setup} className="hover:underline">{plan.setup.name}</MikroSetup.DetailLink>],
            ["Done as", plan.event && <MikroEvent.DetailLink key="event" object={plan.event} className="hover:underline">the recorded event</MikroEvent.DetailLink>],
            [
              "Follows",
              (plan.afterPlan || plan.afterEvent) && (
                <span key="follows">
                  {plan.afterPlan ? (
                    <MikroPlannedEvent.DetailLink object={plan.afterPlan} className="hover:underline">{planName(plan.afterPlan)}</MikroPlannedEvent.DetailLink>
                  ) : (
                    plan.afterEvent && <MikroEvent.DetailLink object={plan.afterEvent} className="hover:underline">{plan.afterEvent.name ?? "an event"}</MikroEvent.DetailLink>
                  )}
                  {plan.offsetDays != null && <span className="text-muted-foreground"> · {plan.offsetDays} days after</span>}
                </span>
              ),
            ],
          ]}
        />
        {plan.participants.length > 0 && (
          <Panel title="Taking part" count={plan.participants.length}>
            <div className="grid gap-1 text-sm">
              {plan.participants.map((participant) => (
                <div key={participant.id} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 text-xs text-muted-foreground first-letter:uppercase">{participant.role}</span>
                  {participant.entity ? (
                    <MikroEntity.DetailLink object={participant.entity} className="font-medium hover:underline">
                      {participant.entity.name}
                    </MikroEntity.DetailLink>
                  ) : (
                    <span>
                      {participant.count} × {participant.kind?.label ?? "any"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </Panel>
        )}
        {plan.setup && open && (
          <Panel title={`${plan.setup.name} that week`}>
            <ScheduleStrip setup={plan.setup.id} around={start} selected={{ start, end }} />
          </Panel>
        )}
        {plan.followers.length > 0 && (
          <Panel title="Followed by" count={plan.followers.length}>
            <div className="grid gap-1 text-sm">
              {plan.followers.map((follower) => (
                <div key={follower.id} className="flex items-center gap-2">
                  <span className="w-40 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {new Date(follower.start).toLocaleDateString(undefined, { day: "numeric", month: "short" })} {rangeText(follower.start, follower.end)}
                  </span>
                  <MikroPlannedEvent.DetailLink object={follower} className="font-medium hover:underline">
                    {planName(follower)}
                  </MikroPlannedEvent.DetailLink>
                  {follower.status !== PlanStatus.Planned && <Chip>{PLAN_STATUS_LABEL[follower.status]}</Chip>}
                </div>
              ))}
            </div>
          </Panel>
        )}
      </PageBody>
    </MikroPlannedEvent.ModelPage>
  );
});

export default PlanPage;
