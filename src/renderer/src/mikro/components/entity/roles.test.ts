import { describe, expect, it } from "vitest";
import { KindCategory, RoleDirection } from "../../api/graphql";
import { canPlay, roleCount, roleName } from "./roles";

const kind = (id: string, label: string) => ({ id, key: label, label });
const mouse = { id: "7", category: KindCategory.Specimen };
const Mouse = kind("7", "Mouse");

describe("roles", () => {
  it("lets an entity fill an incoming role that names its kind, its category, or nothing", () => {
    expect(canPlay({ direction: RoleDirection.ActedOn, kinds: [Mouse], categories: [] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.Applied, kinds: [Mouse], categories: [] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.ActedOn, kinds: [], categories: [KindCategory.Specimen] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.ActedOn, kinds: [], categories: [] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.ActedOn, kinds: [kind("8", "Slice")], categories: [] }, mouse)).toBe(false);
    expect(canPlay({ direction: RoleDirection.Out, kinds: [Mouse], categories: [] }, mouse)).toBe(false);
  });

  it("says how many a role wants in words", () => {
    expect(roleCount({ min: 1, max: 1 })).toBe("one");
    expect(roleCount({ min: 2, max: null })).toBe("at least 2");
    expect(roleCount({ min: 0, max: null })).toBe("any number");
    expect(roleCount({ min: 0, max: 3 })).toBe("up to 3");
    expect(roleCount({ min: 2, max: 4 })).toBe("2 to 4");
  });

  it("calls the implicit role what it is", () => {
    expect(roleName({ key: "reagent", implicit: true })).toBe("reagent used");
    expect(roleName({ key: "subject", implicit: false })).toBe("subject");
  });
});
