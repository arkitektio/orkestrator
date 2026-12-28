import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroPart, MikroSetup } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { PageAction } from "@/core/ui/page-action";
import { cn } from "@/core/util/utils";
import { Ban, CalendarPlus, Clock, Cog, Microscope, X } from "lucide-react";
import { useMemo } from "react";
import { type DetailSetupFragment, Ordering, PlanStatus, useDeleteSetupBlockMutation, useGetPlannedEventsQuery, useGetSetupQuery, useSetInstrumentSetupMutation } from "../api/graphql";
import { SetupDatasets } from "../components/instrument/AcquiredDatasets";
import { instrumentTitle, kindLabel, partMake } from "../components/instrument/instrumentFacts";
import { InstrumentUses } from "../components/instrument/InstrumentUses";
import { partTitle } from "../components/instrument/partFacts";
import { PartIcon } from "../components/instrument/PartTile";
import { InfoRail } from "../components/knowledge/InfoRail";
import { PageBody } from "../components/knowledge/ObjectHeader";
import { Panel, When } from "../components/knowledge/parts";
import { PlanList } from "../components/schedule/PlanList";
import { ScheduleStrip } from "../components/schedule/ScheduleStrip";
import { hoursText, rangeText } from "../components/schedule/scheduleTime";
import { isThere, stayText, thereFirst } from "../components/schedule/setupHardware";
import { HARDWARE_REFRESH } from "../forms/schedule/refresh";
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

/** The parts it has, and the ones it had: each with its time. Nothing when none was said. */
const Parts = ({ setup, onEdit }: { setup: DetailSetupFragment; onEdit: () => void }) => {
  if (setup.parts.length === 0) return null;
  return (
    <Panel
      title="Parts"
      count={setup.parts.length}
      flush
      actions={
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onEdit}>
          Change
        </Button>
      }
    >
      <div className="divide-y divide-border/50">
        {thereFirst(setup.parts).map((stay) => {
          const { part } = stay;
          const make = partMake(part);
          return (
            <MikroPart.Smart key={stay.id} object={part}>
              <div className={cn("flex min-w-0 items-center gap-2 px-3 py-1.5 text-sm", !isThere(stay) && "opacity-60")}>
                <PartIcon kind={part.kind} />
                <MikroPart.DetailLink object={part} className="min-w-0 truncate font-medium hover:underline">
                  {partTitle(part)}
                </MikroPart.DetailLink>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {[kindLabel(part.kind), make !== partTitle(part) && make].filter(Boolean).join(" · ")}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{stayText(stay)}</span>
              </div>
            </MikroPart.Smart>
          );
        })}
      </div>
    </Panel>
  );
};

/** What it was, each time its hardware changed. Nothing when no instrument was said to be it. */
const Instruments = ({ setup, onAdd }: { setup: DetailSetupFragment; onAdd: () => void }) => {
  const [put] = useSetInstrumentSetupMutation({ refetchQueries: HARDWARE_REFRESH });
  if (setup.revisions.length === 0) return null;
  return (
    <Panel
      title="Instruments"
      count={setup.revisions.length}
      flush
      actions={
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onAdd}>
          Add
        </Button>
      }
    >
      <InstrumentUses
        instruments={setup.revisions}
        onTakeOut={(instrument) =>
          void put({ variables: { input: { instrument: instrument.id, setup: null } } }).catch(reportErrorAs(`Couldn't take ${instrumentTitle(instrument)} out`))
        }
      />
    </Panel>
  );
};

/**
 * One setup: its week (closed, taken and free, where a click plans in a free
 * slot), the times it is blocked, what is planned on it, the hardware it is
 * made of, and what was acquired on it. Its hours are at the side.
 */
export const SetupPage = asDetailQueryRoute(useGetSetupQuery, ({ data }) => {
  const setup = data.setup;
  const { openDialog } = useDialog();
  const [unblock] = useDeleteSetupBlockMutation({ refetchQueries: SCHEDULE_REFRESH });
  const editHours = () => openDialog("setsetuphours", { setup: setup.id });
  const editParts = () => openDialog("setupparts", { setup: setup.id });
  const addInstruments = () => openDialog("setupinstruments", { setup: setup.id });
  return (
    <MikroSetup.ModelPage
      object={setup}
      title={setup.name}
      help={MIKRO_HELP.setup}
      crumbs={{ [setup.id]: setup.name }}
      actions={<MikroSetup.Actions object={setup} />}
      pageActions={
        <>
          <PageAction size="sm" icon={<Cog className="h-4 w-4" />} onClick={editParts}>
            Parts
          </PageAction>
          <PageAction size="sm" icon={<Microscope className="h-4 w-4" />} onClick={addInstruments}>
            Add Instruments
          </PageAction>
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
        <Parts setup={setup} onEdit={editParts} />
        <Instruments setup={setup} onAdd={addInstruments} />
        <SetupDatasets setup={setup} />
      </PageBody>
    </MikroSetup.ModelPage>
  );
});

export default SetupPage;
