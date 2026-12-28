import { describe, expect, it } from "vitest";
import { flavourVerdict, matchRequirement, satisfiesSpecifier, type GrantedHub, type HubService } from "./compatibility";

const service = (over: Partial<HubService> = {}): HubService => ({
  instanceId: "mikro",
  service: "live.arkitekt.mikro",
  name: "Mikro",
  version: "12.3.0",
  healthy: true,
  reason: null,
  ...over,
});

const hub = (services: HubService[], reportedAt: string | null = "2026-12-18T10:00:00Z"): GrantedHub => ({
  hub: { id: "1", name: "lab", online: true, reportedAt },
  services,
});

const mikro = { key: "mikro", service: "live.arkitekt.mikro", optional: false };

describe("satisfiesSpecifier", () => {
  it.each([
    ["12.3.0", ">=12.1,<14", true],
    ["14.0.0", ">=12.1,<14", false],
    ["12.0.9", ">=12.1,<14", false],
    ["v12.1", ">=12.1", true],
    ["12.1.0rc1", ">=12.1", true],
    ["12.4.2", "==12.4.*", true],
    ["12.5.0", "==12.4.*", false],
    ["12.5.0", "!=12.4.*", true],
    ["12.4.0", "~=12.2", true],
    ["13.0.0", "~=12.2", false],
    ["12.2.9", "~=12.2.1", true],
    ["12.3.0", "~=12.2.1", false],
    ["1.0", "==1.0.0", true],
    ["2.0", ">1.9 , <= 2.0", true],
  ])("%s in %s is %s", (version, specifier, expected) => {
    expect(satisfiesSpecifier(version, specifier)).toBe(expected);
  });

  it("holds for no specifier", () => {
    expect(satisfiesSpecifier("anything", null)).toBe(true);
    expect(satisfiesSpecifier("anything", "  ")).toBe(true);
  });

  it("cannot tell an unreadable version or clause", () => {
    expect(satisfiesSpecifier("latest", ">=1")).toBeUndefined();
    expect(satisfiesSpecifier("1.0", ">=banana")).toBeUndefined();
  });
});

describe("matchRequirement", () => {
  it("meets with a healthy instance in range", () => {
    const match = matchRequirement({ ...mikro, version: ">=12.1,<14" }, hub([service()]));
    expect(match.status).toBe("meets");
    expect(match.instance?.version).toBe("12.3.0");
  });

  it("is outside when no instance is in range, which is advisory", () => {
    expect(matchRequirement({ ...mikro, version: ">=13" }, hub([service()])).status).toBe("outside");
  });

  it("is down when the only instance in range is unhealthy", () => {
    expect(matchRequirement(mikro, hub([service({ healthy: false })])).status).toBe("down");
  });

  it("prefers the best of several instances", () => {
    const match = matchRequirement(
      { ...mikro, version: ">=12" },
      hub([service({ instanceId: "old", version: "11.0" }), service({ instanceId: "new", version: "12.5" })]),
    );
    expect(match).toMatchObject({ status: "meets", instance: { instanceId: "new" } });
  });

  it("is missing when required and absent when optional", () => {
    const other = service({ service: "live.arkitekt.kraph" });
    expect(matchRequirement(mikro, hub([other])).status).toBe("missing");
    expect(matchRequirement({ ...mikro, optional: true }, hub([other])).status).toBe("absent");
  });

  it("matches the service identifier regardless of case", () => {
    expect(matchRequirement(mikro, hub([service({ service: "Live.Arkitekt.Mikro" })])).status).toBe("meets");
  });

  it("needs no health report", () => {
    expect(matchRequirement(mikro, hub([service({ healthy: null })], null)).status).toBe("meets");
  });

  it("is unknown when no service of the hub is named", () => {
    expect(matchRequirement(mikro, hub([])).status).toBe("unknown");
    expect(matchRequirement(mikro, { hub: null, services: [] }).status).toBe("unknown");
  });
});

describe("flavourVerdict", () => {
  it("runs, warns, blocks, or cannot tell", () => {
    expect(flavourVerdict(["meets", "absent"])).toBe("runs");
    expect(flavourVerdict([])).toBe("runs");
    expect(flavourVerdict(["meets", "outside"])).toBe("warns");
    expect(flavourVerdict(["down"])).toBe("warns");
    expect(flavourVerdict(["outside", "missing"])).toBe("blocked");
    expect(flavourVerdict(["missing", "unknown"])).toBe("unknown");
  });
});
