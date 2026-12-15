import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroInstrument, MikroSetup } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { PageAction } from "@/core/ui/page-action";
import { Ban, CalendarPlus, Clock, X } from "lucide-react";
import { useMemo } from "react";
import { Ordering, PlanStatus, useDeleteSetupBlockMutation, useGetPlannedEventsQuery, useGetSetupQuery } from "../api/graphql";
import { shortRef } from "../components/instrument/instrumentFacts";
import { InfoRail } from "../components/knowledge/InfoRail";
import { PageBody } from "../components/knowledge/ObjectHeader";
import { Panel, When } from "../components/knowledge/parts";
import { PlanList } from "../components/schedule/PlanList";
import { ScheduleStrip } from "../components/schedule/ScheduleStrip";
import { hoursText, rangeText } from "../components/schedule/scheduleTime";
import { SCHEDULE_REFRESH } from "../forms/schedule/SetupForms";
import { MIKRO_HELP } from "../help";
import { RekuestGuard } from "@/rekuest/api/hooks";
import { BookingRow, CalendarOfThing, useThingBookings } from "@/rekuest/components/calendar/Bookings";

const SOONEST = [{ start: Ordering.Asc }];

/** What is still planned on it, soonest first; nothing when there is none. */
const Upcoming = ({ setup }: { setup: string }) => {
  const from = useMemo(() => new Date().toISOString(), []);
  const { data } = useGetPlannedEventsQuery({
    variables: { filters: { setups: [setup], status: [PlanStatus.Planned], from_: from }, ordering: SOONEST, pagination: { limit: 50 } },
  });
  const plans = data?.plannedEvents ?? [];
  if (!plans.length) return null;
  return (
    <Panel title="Planned on it" count={plans.length} flush>
      <PlanList plans={plans} showSetup={false} />
    </Panel>
  );
};

/** What tasks book it in the next two weeks (rekuest's calendar); mounted under `RekuestGuard`. */
const Booked = ({ setup }: { setup: string }) => {
  const thing = { identifier: "@mikro/setup", object: setup };
  const { bookings } = useThingBookings(thing);
  return (
    <Panel title="Booked" count={bookings.length} actions={<CalendarOfThing thing={thing} />} flush>
      {bookings.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">No task books it in the next two weeks.</p>
      ) : (
        <div className="divide-y divide-border/50">
          {bookings.map((booking) => (
            <BookingRow key={booking.id} booking={booking} />
          ))}
        </div>
      )}
    </Panel>
  );
};

/**
 * One setup: its week (closed, taken and free, where a click plans in a free
 * slot), the times it is blocked, and what is planned on it. Its hours and
 * instruments are at the side.
 */
export const SetupPage = asDetailQueryRoute(useGetSetupQuery, ({ data }) => {
  const setup = data.setup;
  const { openDialog } = useDialog();
  const [unblock] = useDeleteSetupBlockMutation({ refetchQueries: SCHEDULE_REFRESH });
  const editHours = () => openDialog("setsetuphours", { setup: setup.id });
  return (
    <MikroSetup.ModelPage
      object={setup}
      title={setup.name}
      help={MIKRO_HELP.setup}
      crumbs={{ [setup.id]: setup.name }}
      actions={<MikroSetup.Actions object={setup} />}
      pageActions={
        <>
          <PageAction size="sm" icon={<Clock className="h-4 w-4" />} onClick={editHours}>
            Hours
          </PageAction>
          <PageAction size="sm" icon={<Ban className="h-4 w-4" />} onClick={() => openDialog("blocksetup", { setup: setup.id })}>
            Block Time
          </PageAction>
          <PageAction alwaysShow size="sm" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => openDialog("planevent", { setup: setup.id }, { size: "large" })}>
            Plan
          </PageAction>
          <MikroSetup.ObjectButton alwaysShow object={setup} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={setup.name}
            description={setup.description}
            rows={[
              ["Category", setup.category],
              [
                "Hours",
                <button key="hours" type="button" className="text-left hover:underline" onClick={editHours}>
                  {setup.hours ? hoursText(setup.hours.weekly) : "Bookable any time"}
                </button>,
              ],
              ["Time zone", setup.hours?.timezone],
              [
                "Instruments",
                setup.revisions.length > 0 && (
                  <div key="instruments" className="flex flex-col gap-0.5">
                    {setup.revisions.map((instrument) => (
                      <MikroInstrument.DetailLink key={instrument.id} object={instrument} className="hover:underline">
                        {instrument.name ?? <span className="font-mono">{shortRef(instrument.ref)}</span>}
                      </MikroInstrument.DetailLink>
                    ))}
                  </div>
                ),
              ],
              ["Datasets", setup.datasetCount > 0 && String(setup.datasetCount)],
              ["Made", <When key="made" at={setup.createdAt} />],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="SetupDetail"
    >
      <PageBody>
        <Panel title="Week">
          <ScheduleStrip setup={setup.id} onPick={(start) => openDialog("planevent", { setup: setup.id, start: start.toISOString() }, { size: "large" })} />
        </Panel>
        {setup.blocks.length > 0 && (
          <Panel title="Blocked" count={setup.blocks.length} flush>
            <div className="divide-y divide-border/50">
              {setup.blocks.map((block) => (
                <div key={block.id} className="group flex items-center gap-2 px-3 py-1.5 text-sm">
                  <span className="w-48 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {new Date(block.start).toLocaleDateString(undefined, { day: "numeric", month: "short" })} {rangeText(block.start, block.end)}
                    {new Date(block.end).toDateString() !== new Date(block.start).toDateString() &&
                      ` (${new Date(block.end).toLocaleDateString(undefined, { day: "numeric", month: "short" })})`}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{block.reason ?? <span className="text-muted-foreground">Blocked</span>}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6 opacity-0 group-hover:opacity-100"
                    title="Unblock"
                    aria-label="Unblock"
                    onClick={() => void unblock({ variables: { id: block.id } }).catch(reportErrorAs("Couldn't unblock the setup"))}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
        )}
        <RekuestGuard>
          <Booked setup={setup.id} />
        </RekuestGuard>
        <Upcoming setup={setup.id} />
      </PageBody>
    </MikroSetup.ModelPage>
  );
});

export default SetupPage;
