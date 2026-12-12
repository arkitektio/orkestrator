import { describe, expect, it } from "vitest";
import { KindCategory, RoleDirection } from "../../api/graphql";
import { canPlay, roleCount, roleName } from "./roles";

const kind = (id: string, label: string) => ({ id, key: label, label });
const mouse = { id: "7", category: KindCategory.Specimen };
const Mouse = kind("7", "Mouse");

describe("roles", () => {
  it("lets an entity fill an incoming role that names its kind, its category, or nothing", () => {
    expect(canPlay({ direction: RoleDirection.Through, kinds: [Mouse], categories: [] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.In, kinds: [Mouse], categories: [] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.Through, kinds: [], categories: [KindCategory.Specimen] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.Through, kinds: [], categories: [] }, mouse)).toBe(true);
    expect(canPlay({ direction: RoleDirection.Through, kinds: [kind("8", "Slice")], categories: [] }, mouse)).toBe(false);
    expect(canPlay({ direction: RoleDirection.Out, kinds: [Mouse], categories: [] }, mouse)).toBe(false);
  });

  it("leaves reagent roles to reagents: the implicit one, and one asking for a tag", () => {
    const pfa = { id: "9", category: KindCategory.Reagent, tags: ["fixative"] };
    const used = { direction: RoleDirection.In, kinds: [], categories: [], implicit: true };
    expect(canPlay(used, mouse)).toBe(false);
    expect(canPlay(used, pfa)).toBe(true);
    const fixative = { direction: RoleDirection.In, kinds: [], categories: [], tags: ["fixative"] };
    expect(canPlay(fixative, mouse)).toBe(false);
    expect(canPlay(fixative, pfa)).toBe(true);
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
