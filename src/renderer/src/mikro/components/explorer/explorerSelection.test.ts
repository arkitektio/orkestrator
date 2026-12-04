import { describe, expect, it } from "vitest";
import { refusesInto } from "../folder/useFileIntoFolder";
import { clickSelection, freeName, keyRange, moveSelection, stepFocus } from "./explorerSelection";

const order = ["a", "b", "c", "d", "e"];
const plain = { range: false, toggle: false };
const toggle = { range: false, toggle: true };
const range = { range: true, toggle: false };

describe("clickSelection", () => {
  it("a plain click selects only the clicked row and anchors there", () => {
    expect(clickSelection(order, ["a", "c"], "a", "d", plain)).toEqual({ selected: ["d"], anchor: "d" });
  });

  it("Ctrl/⌘ flips the clicked row, keeping display order", () => {
    expect(clickSelection(order, ["d"], "d", "b", toggle)).toEqual({ selected: ["b", "d"], anchor: "b" });
    expect(clickSelection(order, ["b", "d"], "b", "d", toggle)).toEqual({ selected: ["b"], anchor: "d" });
  });

  it("Shift selects from the anchor to the row, either direction, keeping the anchor", () => {
    expect(clickSelection(order, ["b"], "b", "d", range)).toEqual({ selected: ["b", "c", "d"], anchor: "b" });
    expect(clickSelection(order, ["d"], "d", "a", range)).toEqual({ selected: ["a", "b", "c", "d"], anchor: "d" });
  });

  it("Shift with no anchor on the page acts from the row itself", () => {
    expect(clickSelection(order, [], "gone", "c", range)).toEqual({ selected: ["c"], anchor: "c" });
  });

  it("Ctrl+Shift adds the range to what is selected", () => {
    expect(clickSelection(order, ["a"], "c", "e", { range: true, toggle: true }).selected).toEqual(["a", "c", "d", "e"]);
  });
});

describe("moveSelection", () => {
  it("plain arrows move the selection with the focus", () => {
    expect(moveSelection(order, ["b"], "b", "c", plain)).toEqual({ selected: ["c"], anchor: "c" });
  });

  it("Shift+arrows stretch from the anchor", () => {
    expect(moveSelection(order, ["b", "c"], "b", "d", range)).toEqual({ selected: ["b", "c", "d"], anchor: "b" });
  });

  it("Ctrl+arrows move only the focus", () => {
    expect(moveSelection(order, ["b"], "b", "d", toggle)).toEqual({ selected: ["b"], anchor: "b" });
  });
});

describe("stepFocus", () => {
  it("walks a list and stops at the ends", () => {
    expect(stepFocus(5, 0, "ArrowUp")).toBe(0);
    expect(stepFocus(5, 4, "ArrowDown")).toBe(4);
    expect(stepFocus(5, 2, "ArrowDown")).toBe(3);
    expect(stepFocus(5, 2, "ArrowRight")).toBe(2);
  });

  it("steps a row at a time in a grid", () => {
    expect(stepFocus(10, 1, "ArrowDown", 4)).toBe(5);
    expect(stepFocus(10, 7, "ArrowDown", 4)).toBe(7);
    expect(stepFocus(10, 5, "ArrowLeft", 4)).toBe(4);
  });

  it("starts at an end when nothing is focused", () => {
    expect(stepFocus(5, -1, "ArrowDown")).toBe(0);
    expect(stepFocus(5, -1, "ArrowUp")).toBe(4);
    expect(stepFocus(0, -1, "ArrowDown")).toBe(-1);
  });
});

describe("keyRange", () => {
  it("is inclusive and order-independent", () => {
    expect(keyRange(order, "d", "b")).toEqual(["b", "c", "d"]);
  });
});

describe("freeName", () => {
  it("numbers a taken name, ignoring case", () => {
    expect(freeName("New folder", [])).toBe("New folder");
    expect(freeName("New folder", ["new folder", "New folder (2)"])).toBe("New folder (3)");
  });
});

describe("refusesInto", () => {
  const target = { id: "5", ancestorIds: ["1", "3"] };
  it("refuses a folder into itself or into its own subtree", () => {
    expect(refusesInto(target, { identifier: "@mikro/folder", id: "5" })).toBe(true);
    expect(refusesInto(target, { identifier: "@mikro/folder", id: "3" })).toBe(true);
  });
  it("takes any other folder, and any non-folder with the same id", () => {
    expect(refusesInto(target, { identifier: "@mikro/folder", id: "9" })).toBe(false);
    expect(refusesInto(target, { identifier: "@mikro/file", id: "3" })).toBe(false);
  });
});
