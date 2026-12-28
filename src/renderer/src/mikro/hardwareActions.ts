import type { ModuleServices } from "@/core/connection/arkitekt/host";
import type { Action } from "@/core/smart/localactions/LocalActionProvider";
import { Cog, Microscope, Wrench } from "lucide-react";
import { SetInstrumentSetupDocument, type SetInstrumentSetupMutation, type SetInstrumentSetupMutationVariables } from "./api/graphql";
import { HARDWARE_REFRESH } from "./forms/schedule/refresh";

type MikroAction = Action<ModuleServices<"mikro">>;

const ALONE = { type: "nopartner" } as const;
const SETUP = { type: "identifier", identifier: "@mikro/setup" } as const;

const idsOf = (items: readonly { identifier: string; id: string }[] | undefined, identifier: string) =>
  (items ?? []).filter((item) => item.identifier === identifier).map((item) => item.id);

/** Saying which setup (the physical machine) parts and instruments belong to, from either side. */
export const HARDWARE_ACTIONS: Record<string, MikroAction> = {
  "put-part-in-setup": {
    title: "Put in Setup…",
    description: "Say which machine it is on, and since when",
    icon: Wrench,
    conditions: [{ type: "identifier", identifier: "@mikro/part" }, ALONE],
    execute: async ({ state, dialog }) => {
      dialog.openDialog("putinsetup", { parts: idsOf(state.left, "@mikro/part") });
    },
  },
  "put-instrument-in-setup": {
    title: "Put in Setup…",
    description: "Say which machine it is a revision of, or take it out",
    icon: Wrench,
    conditions: [{ type: "identifier", identifier: "@mikro/instrument" }, ALONE],
    execute: async ({ state, dialog }) => {
      dialog.openDialog("putinsetup", { instruments: idsOf(state.left, "@mikro/instrument") });
    },
  },
  "setup-parts": {
    title: "Parts…",
    description: "Which parts it has or had, and when",
    icon: Cog,
    conditions: [SETUP, ALONE],
    execute: async ({ state, dialog }) => {
      const [setup] = state.left;
      if (!setup) throw new Error("Which setup?");
      dialog.openDialog("setupparts", { setup: setup.id });
    },
  },
  "setup-instruments": {
    title: "Add Instruments…",
    description: "The instruments data was acquired on that are this machine",
    icon: Microscope,
    conditions: [SETUP, ALONE],
    execute: async ({ state, dialog }) => {
      const [setup] = state.left;
      if (!setup) throw new Error("Which setup?");
      dialog.openDialog("setupinstruments", { setup: setup.id });
    },
  },
  // Dropped onto a setup: a part asks since when, an instrument has nothing to ask.
  "drop-part-on-setup": {
    title: "Put on This Setup…",
    description: "The dropped parts are on this machine; say since when",
    icon: Cog,
    conditions: [SETUP, { type: "partner", partner: "@mikro/part" }],
    execute: async ({ state, dialog }) => {
      const [setup] = idsOf(state.left, "@mikro/setup");
      const add = idsOf(state.right, "@mikro/part");
      if (!setup || add.length === 0) throw new Error("Drop parts onto a setup");
      dialog.openDialog("setupparts", { setup, add });
    },
  },
  "drop-instrument-on-setup": {
    title: "Add to This Setup",
    description: "The dropped instruments are this machine",
    icon: Microscope,
    conditions: [SETUP, { type: "partner", partner: "@mikro/instrument" }],
    execute: async ({ state, services }) => {
      const [setup] = idsOf(state.left, "@mikro/setup");
      const instruments = idsOf(state.right, "@mikro/instrument");
      if (!setup || instruments.length === 0) throw new Error("Drop instruments onto a setup");
      for (const instrument of instruments) {
        await services.mikro.client.mutate<SetInstrumentSetupMutation, SetInstrumentSetupMutationVariables>({
          mutation: SetInstrumentSetupDocument,
          variables: { input: { instrument, setup } },
          refetchQueries: HARDWARE_REFRESH,
        });
      }
    },
  },
};
