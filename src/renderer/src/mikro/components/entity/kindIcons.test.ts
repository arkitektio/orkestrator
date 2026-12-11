import { Brain, CircleDashed, Layers, Rat } from "lucide-react";
import { describe, expect, it } from "vitest";
import { KindCategory } from "../../api/graphql";
import { CATEGORY_ICON } from "../knowledge/icons";
import { kindIcon } from "./kindIcons";

describe("kindIcon", () => {
  it("reads the symbol off the kind's name", () => {
    expect(kindIcon({ label: "Mouse", key: "Mouse", category: KindCategory.Specimen })).toBe(Rat);
    expect(kindIcon({ label: "Brain slice", key: "BrainSlice", category: KindCategory.Specimen })).toBe(Brain);
    expect(kindIcon({ label: "Slice", key: "Slice", category: KindCategory.Specimen })).toBe(Layers);
  });

  it("reads camel-case and snake-case keys as words", () => {
    expect(kindIcon({ key: "PyramidalCell", category: KindCategory.Structure })).toBe(CircleDashed);
    expect(kindIcon({ key: "pyramidal_cell", category: KindCategory.Structure })).toBe(CircleDashed);
  });

  it("falls back to the category, and keeps the flask for reagents", () => {
    expect(kindIcon({ label: "Batch 4", key: "Batch4", category: KindCategory.Structure })).toBe(CATEGORY_ICON[KindCategory.Structure]);
    expect(kindIcon({ label: "Mouse IgG", key: "MouseIgG", category: KindCategory.Reagent })).toBe(CATEGORY_ICON[KindCategory.Reagent]);
  });

  it("does not match inside another word", () => {
    expect(kindIcon({ label: "Category", key: "Category", category: KindCategory.Structure })).toBe(CATEGORY_ICON[KindCategory.Structure]);
  });
});
