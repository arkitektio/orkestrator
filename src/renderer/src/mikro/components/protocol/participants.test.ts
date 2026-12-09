import { describe, expect, it } from "vitest";
import { KindCategory, RoleDirection } from "../../api/graphql";
import { participantName, participantRow, participantSentence } from "./participants";

const kind = (id: string, label: string) => ({ id, key: label.replace(/ /g, ""), label });

describe("participants", () => {
  it("names a participant so that no two share a name", () => {
    expect(participantName(KindCategory.Reagent, [], [])).toBe("reagent");
    expect(participantName(KindCategory.Reagent, [], ["reagent", "Reagent2"])).toBe("reagent3");
    expect(participantName(KindCategory.Specimen, [kind("3", "Brain Slice")], [])).toBe("brain_slice");
  });

  it("names a participant admitting one tag after the tag, as a key", () => {
    expect(participantName(KindCategory.Reagent, [], [], ["antibody"])).toBe("antibody");
    expect(participantName(KindCategory.Reagent, [], ["antibody"], ["antibody"])).toBe("antibody2");
    expect(participantName(KindCategory.Reagent, [], [], ["10x buffer"])).toBe("x_buffer");
    expect(participantName(KindCategory.Reagent, [], [], ["42"])).toBe("reagent");
  });

  it("lets named kinds win over the whole category", () => {
    const pick = { sort: KindCategory.Specimen as const, direction: RoleDirection.Out, min: "1", max: "1", key: "slice" };
    expect(participantRow({ ...pick, kinds: [] }).category).toBe(KindCategory.Specimen);
    expect(participantRow({ ...pick, kinds: [kind("4", "Slice")] }).category).toBe("ANY");
  });

  it("reads as a sentence", () => {
    expect(participantSentence({ kinds: [kind("1", "Mouse")], category: "ANY", min: "1", max: "1" })).toBe("one Mouse");
    expect(participantSentence({ kinds: [], category: KindCategory.Reagent, min: "0", max: "" })).toBe("any number of reagents");
    expect(participantSentence({ kinds: [kind("4", "Slice"), kind("5", "Culture")], category: "ANY", min: "2", max: "4" })).toBe("2 to 4 Slice or Culture");
    expect(participantSentence({ kinds: [], category: "ANY", min: "1", max: "1" })).toBe("one of anything");
  });
});
