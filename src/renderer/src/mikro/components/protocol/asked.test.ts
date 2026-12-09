// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { askedOf } from "./asked";

const role = (key: string) => ({ type: "role", role: key, children: [{ text: "" }] });
const value = (key: string) => ({ type: "parameter", parameter: key, children: [{ text: "" }] });
const steps = (...nodes: object[]) => [{ type: "h1", title: true, children: [{ text: "Inject" }] }, { type: "p", children: [{ text: "Take " }, ...nodes, { text: "." }] }];
const declared = { roles: [{ key: "mouse" }, { key: "virus" }, { key: "reagent" }], parameters: [{ key: "temperature" }, { key: "duration" }] };

describe("what recording an event asks for", () => {
  it("asks only for the participants and values the steps name", () => {
    const asked = askedOf({ ...declared, document: steps(role("mouse"), value("temperature")) });
    expect(asked.roles.map((r) => r.key)).toEqual(["mouse"]);
    expect(asked.parameters.map((p) => p.key)).toEqual(["temperature"]);
    expect(asked.named).toBe(true);
  });

  it("keeps the role the entity it was opened from takes part in", () => {
    expect(askedOf({ ...declared, document: steps(role("mouse")) }, "virus").roles.map((r) => r.key)).toEqual(["mouse", "virus"]);
  });

  it("asks for everything declared when the steps name nothing", () => {
    expect(askedOf({ ...declared, document: steps() })).toMatchObject({ roles: declared.roles, parameters: declared.parameters, named: false });
    expect(askedOf({ ...declared, document: null }).named).toBe(false);
  });
});
