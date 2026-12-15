import type { ModuleServices } from "@/core/connection/arkitekt/host";
import { buildDeleteAction } from "@/core/smart/localactions/builders/deleteAction";
import type { Action } from "@/core/smart/localactions/LocalActionProvider";
import { Ban, CalendarClock, CalendarPlus, ClipboardCheck, Clock, Pencil, SkipForward, XCircle } from "lucide-react";
import {
  DeletePlannedEventDocument,
  DeleteSetupDocument,
  GetPlannedEventDocument,
  type GetPlannedEventQuery,
  type GetPlannedEventQueryVariables,
  PlanStatus,
  SetPlannedEventStatusDocument,
  type SetPlannedEventStatusMutation,
  type SetPlannedEventStatusMutationVariables,
} from "./api/graphql";

type MikroAction = Action<ModuleServices<"mikro">>;

const PLAN = { type: "identifier", identifier: "@mikro/plannedevent" } as const;
const SETUP = { type: "identifier", identifier: "@mikro/setup" } as const;
const ALONE = { type: "nopartner" } as const;

const REFRESH = ["GetPlannedEvents", "GetPlannedEvent", "GetSetupSchedule", "GetSetup"];

/** Close plans without doing them: skipped (not this time) or cancelled (not at all). */
const closePlans = (status: PlanStatus.Skipped | PlanStatus.Cancelled): MikroAction["execute"] =>
  async ({ state, services, confirm }) => {
    const plans = state.left.filter((item) => item.identifier === "@mikro/plannedevent");
    if (!plans.length) throw new Error("Which plan?");
    const verb = status === PlanStatus.Skipped ? "Skip" : "Cancel";
    const confirmed = await confirm({
      title: plans.length === 1 ? `${verb} this plan?` : `${verb} ${plans.length} plans?`,
      description: status === PlanStatus.Skipped ? "It stays on the calendar as skipped, and frees its setup." : "It stays on the calendar as cancelled, and frees its setup.",
      confirmLabel: verb,
    });
    if (!confirmed) return;
    const client = services.mikro.client;
    for (const plan of plans) {
      await client.mutate<SetPlannedEventStatusMutation, SetPlannedEventStatusMutationVariables>({
        mutation: SetPlannedEventStatusDocument,
        variables: { input: { id: plan.id, status } },
      });
    }
    await client.refetchQueries({ include: REFRESH });
  };

/** The lab calendar: planning protocols, booking setups, and doing plans. Spread into `MIKRO_ACTIONS`. */
export const SCHEDULE_ACTIONS: Record<string, MikroAction> = {
  "plan-protocol": {
    title: "Plan…",
    description: "Put it on the lab calendar: when, to whom, on which setup",
    icon: CalendarPlus,
    conditions: [{ type: "identifier", identifier: "@mikro/protocol" }, ALONE],
    execute: async ({ state, dialog }) => {
      const [protocol] = state.left;
      if (!protocol) throw new Error("Which protocol?");
      dialog.openDialog("planevent", { protocol: protocol.id }, { size: "large" });
    },
  },
  "plan-on-setup": {
    title: "Plan on It…",
    description: "Book it for a protocol, in a free slot of its week",
    icon: CalendarPlus,
    conditions: [SETUP, ALONE],
    execute: async ({ state, dialog }) => {
      const [setup] = state.left;
      if (!setup) throw new Error("Which setup?");
      dialog.openDialog("planevent", { setup: setup.id }, { size: "large" });
    },
  },
  "setup-hours": {
    title: "Hours…",
    description: "When it can be booked, each week",
    icon: Clock,
    conditions: [SETUP, ALONE],
    execute: async ({ state, dialog }) => {
      const [setup] = state.left;
      if (!setup) throw new Error("Which setup?");
      dialog.openDialog("setsetuphours", { setup: setup.id });
    },
  },
  "block-setup": {
    title: "Block Time…",
    description: "Maintenance, a service visit: it cannot be booked then",
    icon: Ban,
    conditions: [SETUP, ALONE],
    execute: async ({ state, dialog }) => {
      const [setup] = state.left;
      if (!setup) throw new Error("Which setup?");
      dialog.openDialog("blocksetup", { setup: setup.id });
    },
  },
  "edit-setup": {
    title: "Edit Setup…",
    description: "Its name, category or description",
    icon: Pencil,
    conditions: [SETUP, ALONE],
    execute: async ({ state, dialog }) => {
      const [setup] = state.left;
      if (!setup) throw new Error("Which setup?");
      dialog.openDialog("editsetup", { setup: setup.id });
    },
  },
  "record-plan": {
    title: "Record…",
    description: "It was done: record the event, and the plan is done",
    icon: ClipboardCheck,
    conditions: [PLAN, ALONE],
    execute: async ({ state, dialog, services }) => {
      const [item] = state.left;
      if (!item) throw new Error("Which plan?");
      const { data } = await services.mikro.client.query<GetPlannedEventQuery, GetPlannedEventQueryVariables>({ query: GetPlannedEventDocument, variables: { id: item.id } });
      const plan = data.plannedEvent;
      if (plan.status !== PlanStatus.Planned) throw new Error("It is no longer planned");
      if (!plan.protocol) throw new Error("Its protocol is hidden from you");
      dialog.openDialog(
        "recordevent",
        {
          protocol: plan.protocol.id,
          plan: plan.id,
          participants: plan.participants.flatMap((participant) => (participant.entity ? [{ entity: participant.entity.id, role: participant.role }] : [])),
          note: plan.note ?? undefined,
        },
        { size: "large" },
      );
    },
  },
  "change-plan": {
    title: "Change Plan…",
    description: "Move it, or book another setup",
    icon: CalendarClock,
    conditions: [PLAN, ALONE],
    execute: async ({ state, dialog }) => {
      const [plan] = state.left;
      if (!plan) throw new Error("Which plan?");
      dialog.openDialog("planevent", { plan: plan.id }, { size: "large" });
    },
  },
  "skip-plan": {
    title: "Skip",
    description: "Not this time: it stays on the calendar as skipped",
    icon: SkipForward,
    conditions: [PLAN, ALONE],
    execute: closePlans(PlanStatus.Skipped),
  },
  "cancel-plan": {
    title: "Cancel Plan",
    description: "Not at all: it stays on the calendar as cancelled",
    icon: XCircle,
    conditions: [PLAN, ALONE],
    execute: closePlans(PlanStatus.Cancelled),
  },
  "delete-plan": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Plan",
    identifier: "@mikro/plannedevent",
    description: "Take it off the calendar",
    service: "mikro",
    typename: "PlannedEvent",
    mutation: DeletePlannedEventDocument,
  }),
  "delete-setup": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Setup",
    identifier: "@mikro/setup",
    description: "Delete the setup. Its instruments stay, ungrouped",
    service: "mikro",
    typename: "Setup",
    mutation: DeleteSetupDocument,
  }),
};
