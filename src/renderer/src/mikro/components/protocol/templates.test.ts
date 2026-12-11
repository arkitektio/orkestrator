import { describe, expect, it } from "vitest";
import { KindCategory, RoleDirection } from "../../api/graphql";
import { canPlay } from "../entity/roles";
import { rolesOf } from "./protocolForm";
import { PROTOCOL_TEMPLATES, templateValues } from "./templates";

const mouse = { entity: "1", kind: { id: "7", key: "Mouse", label: "Mouse", category: KindCategory.Specimen } };
const of = (id: string) => PROTOCOL_TEMPLATES.find((template) => template.id === id)!;

describe("protocol templates", () => {
  it("gives each template the sides its name promises", () => {
    const sides = (id: string) => {
      const roles = templateValues(of(id)).roles;
      const count = (direction: RoleDirection) => roles.filter((r) => r.direction === direction).length;
      return [count(RoleDirection.ActedOn), count(RoleDirection.Applied), count(RoleDirection.Out)];
    };
    expect(sides("alter")).toEqual([1, 1, 0]);
    expect(sides("transform")).toEqual([1, 0, 1]);
    expect(sides("create")).toEqual([0, 0, 1]);
    expect(sides("combine")).toEqual([1, 0, 1]);
    expect(sides("end")).toEqual([1, 0, 0]);
    expect(sides("blank")).toEqual([0, 0, 0]);
  });

  it("always leaves a role the entity it is written for can fill", () => {
    for (const template of PROTOCOL_TEMPLATES) {
      const roles = templateValues(template, mouse).roles.map((row, i) => ({ ...rolesOf([row])[0]!, kinds: row.kinds, key: `r${i}` }));
      expect(roles.some((role) => canPlay(role, mouse.kind) && role.kinds.some((kind) => kind.id === "7"))).toBe(true);
    }
  });

  it("names participants with keys the server takes, each once", () => {
    for (const template of PROTOCOL_TEMPLATES) {
      const keys = templateValues(template, mouse).roles.map((role) => role.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) expect(key).toMatch(/^[A-Za-z][A-Za-z0-9_]*$/);
    }
  });
});
