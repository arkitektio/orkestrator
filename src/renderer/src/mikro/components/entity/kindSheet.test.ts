import { describe, expect, it } from "vitest";
import { Ordering, ParameterType } from "../../api/graphql";
import {
  DEFAULT_ORDER,
  NO_FILTERS,
  attributeColumnId,
  filterChips,
  filterOf,
  nextSort,
  orderOf,
  sheetColumns,
  withAttributeFilter,
} from "./kindSheet";

const SEX = { key: "sex", type: ParameterType.Choice, unit: null, choices: [{ value: "f", label: "female" }, { value: "m", label: "male" }] };
const AGE = { key: "age", type: ParameterType.Int, unit: "d", choices: null };
const PEAKS = { key: "peaks", type: ParameterType.Peaks, unit: null, choices: null };
const columns = sheetColumns([SEX, AGE, PEAKS], true);

describe("sheetColumns", () => {
  it("lists the name, each attribute, where it is kept, part of, tag and made", () => {
    expect(columns.map((column) => column.id)).toEqual(["name", "a:sex", "a:age", "a:peaks", "storedIn", "partOf", "reference", "made"]);
  });
  it("orders only by what holds one comparable value, and always keeps the name", () => {
    const by = Object.fromEntries(columns.map((column) => [column.id, column]));
    expect(by["a:sex"].sortable).toBe(true);
    expect(by["a:peaks"].sortable).toBe(false);
    expect(by.storedIn.sortable).toBe(false);
    expect(by.name.hideable).toBe(false);
  });
  it("leaves out where it is kept when the kind is not stored", () => {
    expect(sheetColumns([], false).some((column) => column.id === "storedIn")).toBe(false);
  });
});

describe("orderOf", () => {
  it("is newest first without a sort", () => {
    expect(orderOf(null, columns)).toEqual(DEFAULT_ORDER);
  });
  it("orders by an attribute on the server, empty values last, ties by name", () => {
    expect(orderOf({ column: attributeColumnId("age"), direction: "desc" }, columns)).toEqual([
      { attribute: { key: "age", order: Ordering.DescNullsLast } },
      { name: Ordering.Asc },
    ]);
  });
  it("orders by tag and by what it is part of", () => {
    expect(orderOf({ column: "reference", direction: "asc" }, columns)[0]).toEqual({ reference: Ordering.AscNullsLast });
    expect(orderOf({ column: "partOf", direction: "asc" }, columns)[0]).toEqual({ partOf: Ordering.AscNullsLast });
  });
  it("falls back for a column it cannot order by, or one that is gone", () => {
    expect(orderOf({ column: "a:peaks", direction: "asc" }, columns)).toEqual(DEFAULT_ORDER);
    expect(orderOf({ column: "a:archived", direction: "asc" }, columns)).toEqual(DEFAULT_ORDER);
  });
});

describe("filterOf", () => {
  it("sends only what narrows", () => {
    expect(filterOf("7", "  ", NO_FILTERS)).toEqual({ kind: "7" });
  });
  it("sends the search, the held values, the tag and whether it is stored", () => {
    const filters = { ...withAttributeFilter(NO_FILTERS, "sex", "female"), reference: " cid ", stored: false };
    expect(filterOf("7", "Monkey", filters)).toEqual({
      kind: "7",
      search: "Monkey",
      has: [{ attribute: "sex", equals: "female" }],
      reference: { iContains: "cid" },
      stored: false,
    });
  });
});

describe("filters", () => {
  it("sets, replaces and clears a held value", () => {
    const set = withAttributeFilter(NO_FILTERS, "age", 3);
    expect(withAttributeFilter(set, "age", 4).has).toEqual({ age: 4 });
    expect(withAttributeFilter(set, "age", undefined).has).toEqual({});
  });
  it("says each filter as a chip that clears only itself", () => {
    const filters = { ...withAttributeFilter(withAttributeFilter(NO_FILTERS, "age", 3), "sex", "m"), stored: true };
    const chips = filterChips(filters, [SEX, AGE]);
    // A choice reads as its label, though its stored value is what is sent.
    expect(chips.map((chip) => chip.text)).toEqual(["age is 3 d", "sex is male", "stored"]);
    expect(chips[0].clear(filters)).toEqual({ has: { sex: "m" }, stored: true });
  });
});

describe("nextSort", () => {
  it("goes ascending, descending, then back", () => {
    const asc = nextSort(null, "name");
    expect(asc).toEqual({ column: "name", direction: "asc" });
    const desc = nextSort(asc, "name");
    expect(desc).toEqual({ column: "name", direction: "desc" });
    expect(nextSort(desc, "name")).toBeNull();
    expect(nextSort(desc, "made")).toEqual({ column: "made", direction: "asc" });
  });
});
