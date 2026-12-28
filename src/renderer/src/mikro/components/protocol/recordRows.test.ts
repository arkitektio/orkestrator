// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { KindCategory } from "../../api/graphql";
import { mentionedParameterKeys } from "./parameterMentions";
import { isFull, kindsAdmitted, openRoles, participantsOf, stepsToFill, withPick, withUnknown } from "./recordRows";
import { mentionedKeys } from "./roleMentions";

const role = { key: "antibody", min: 1, max: 2 as number | null };
const kinds = { kinds: [], categories: [], tags: [], implicit: false };

describe("who takes part in an event being recorded", () => {
  it("picks, picks off again, and stops when the role is full", () => {
    let rows = withPick([], role, { entity: "1" });
    rows = withPick(rows, role, { entity: "2" });
    expect(isFull(rows, role)).toBe(true);
    expect(withPick(rows, role, { entity: "3" }).map((r) => r.entity)).toEqual(["1", "2"]);
    expect(withPick(rows, role, { entity: "1" }).map((r) => r.entity)).toEqual(["2"]);
  });

  it("replaces the one of a role for one, leaving the other roles alone", () => {
    const other = withPick([], { key: "mouse" }, { entity: "9" });
    const rows = withPick(withPick(other, { ...role, max: 1 }, { entity: "1" }), { ...role, max: 1 }, { entity: "2" });
    expect(rows.map((r) => r.entity)).toEqual(["9", "2"]);
  });

  it("says which roles still want someone", () => {
    expect(openRoles([role, { key: "mouse", min: 0 }], []).map((r) => r.key)).toEqual(["antibody"]);
    expect(openRoles([role], withPick([], role, { entity: "1" }))).toEqual([]);
  });

  it("sends a new one by name and kind, and refuses one with no name", () => {
    const rows = withPick([], { key: "slice" }, { kind: "k", name: "Slice 3" });
    expect(participantsOf({ roles: [] }, rows)).toEqual([{ role: "slice", name: "Slice 3", kind: "k", partOf: undefined }]);
    expect(() => participantsOf({ roles: [] }, [{ ...rows[0]!, name: " " }])).toThrow("Name the new slice");
  });
});

describe("one nobody knows but by its kind", () => {
  const saved = { role: "antibody", mode: "unknown" as const, participant: "p1", kind: "k", parameters: ["2"] };

  it("is sent as its kind and counts as picked", () => {
    const rows = withPick([], role, { unknown: "k" });
    expect(participantsOf({ roles: [] }, rows)).toEqual([{ role: "antibody", kind: "k" }]);
    expect(openRoles([role], rows)).toEqual([]);
  });

  it("is found out by picking one of its kind, and stays the same participant", () => {
    const rows = withPick([saved], role, { entity: "1", of: "k" });
    expect(rows).toEqual([{ ...saved, mode: "existing", entity: "1", kind: undefined }]);
    expect(participantsOf({ roles: [] }, rows)).toEqual([{ id: "p1", role: "antibody", entity: "1" }]);
    expect(withPick([saved], role, { entity: "1", of: "other" })).toHaveLength(2);
  });

  it("takes one picked back to its kind, keeping what was noted", () => {
    const known = { ...saved, mode: "existing" as const, entity: "1", kind: undefined };
    const back = [{ ...saved, entity: undefined }];
    expect(withUnknown([known], 0, "k")).toEqual(back);
    expect(withPick([known], { ...role, max: 1 }, { unknown: "k" })).toEqual(back);
  });
});

describe("the kinds a role admits", () => {
  it("takes any of its ways in, with the search on all of them", () => {
    const named = { ...kinds, kinds: [{ id: "k1", key: "A", label: "A" }], tags: ["antibody"] };
    expect(kindsAdmitted(named, "neu")).toEqual({ search: "neu", AND: { ids: ["k1"], OR: { tags: ["antibody"] } } });
    expect(kindsAdmitted(kinds)).toEqual({});
    expect(kindsAdmitted({ ...kinds, implicit: true })).toEqual({ AND: { category: [KindCategory.Reagent] } });
  });
});

describe("the text to fill in", () => {
  const chip = { type: "role", role: "mouse", children: [{ text: "" }] };
  const title = { type: "h1", title: true, children: [{ text: "Inject" }] };

  it("leaves the title out and names at the end what the steps do not", () => {
    const steps = stepsToFill([title, { type: "p", children: [{ text: "Take " }, chip] }], { roles: [{ key: "mouse" }, { key: "virus" }], parameters: [{ key: "dose" }] });
    expect(steps).toHaveLength(3);
    expect([...mentionedKeys(steps.slice(1))]).toEqual(["virus"]);
    expect([...mentionedParameterKeys(steps)]).toEqual(["dose"]);
  });

  it("asks for everything in a line when there are no steps", () => {
    expect([...mentionedKeys(stepsToFill(undefined, { roles: [{ key: "mouse" }], parameters: [] }))]).toEqual(["mouse"]);
  });
});
