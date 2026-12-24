// @vitest-environment jsdom
// (the generated rekuest API module reads `window` on import)
import { describe, expect, it } from "vitest";
import { SignalKind, TaskPolicy } from "@/rekuest/api/graphql";
import { initialFromSchedule, initialFromTrigger, pinsFromRule } from "./initial";

describe("editing a rule starts from its policy", () => {
  it("carries a schedule's and a trigger's policy into the builder", () => {
    const schedule = initialFromSchedule({
      name: "Nightly",
      enabled: true,
      policy: TaskPolicy.Auto,
      cron: "0 2 * * *",
      timezone: "UTC",
      ephemeralRuns: false,
      action: { id: "a" },
    });
    expect(schedule.policy).toBe(TaskPolicy.Auto);

    const trigger = initialFromTrigger({
      name: "On image",
      enabled: true,
      policy: TaskPolicy.Ask,
      identifier: "@mikro/image",
      kind: SignalKind.Created,
      port: "image",
      action: { id: "b" },
    });
    expect(trigger.policy).toBe(TaskPolicy.Ask);
  });
});

describe("who a rule's runs use", () => {
  it("is read back as the picker's pins, a level below included", () => {
    const [arm] = pinsFromRule([
      {
        key: "arm",
        auto_resolve: false,
        mapped_agents: [
          {
            key: "arm",
            agent: "7",
            slots: [{ name: "rack", slot: "positions" }],
            dependencies: [{ key: "camera", mapped_agents: [{ key: "camera", agent: "9" }] }],
          },
        ],
      },
    ]);
    expect(arm.mappedAgents[0].agent).toBe("7");
    expect(arm.mappedAgents[0].slots).toEqual([{ name: "rack", slot: "positions" }]);
    expect(arm.mappedAgents[0].dependencies?.[0].mappedAgents[0].agent).toBe("9");
  });
});
