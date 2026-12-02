// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import {
  resolveRowKey,
  toggleRowSelection,
  type Item,
} from "./TableDatasetTable";
import { rowsToCsv } from "./useDuckDbTable";

const COLUMNS = ["t", "value"];

describe("resolveRowKey", () => {
  it("keys a row by its values, so paging and sorting keep pointing at the same row", () => {
    const row: Item = { t: 1, value: 4.5 };

    expect(resolveRowKey(row, COLUMNS)).toBe(
      resolveRowKey({ value: 4.5, t: 1 }, COLUMNS),
    );
    expect(resolveRowKey(row, COLUMNS)).not.toBe(
      resolveRowKey({ t: 1, value: 4.6 }, COLUMNS),
    );
  });

  it("prefers a string id when the parquet carries one", () => {
    expect(resolveRowKey({ id: "abc", t: 1 }, ["id", "t"])).toBe("abc");
  });
});

describe("toggleRowSelection", () => {
  const nearRow: Item = { t: 1, value: 4.5 };
  const farRow: Item = { t: 42, value: 9.5 };
  const near = { key: resolveRowKey(nearRow, COLUMNS), record: nearRow };
  const far = { key: resolveRowKey(farRow, COLUMNS), record: farRow };

  it("captures the record of a ticked row", () => {
    expect(toggleRowSelection({}, near)).toEqual({ [near.key]: nearRow });
  });

  it("keeps rows ticked further up once their block is evicted", () => {
    // `near` is long gone from the block cache; only the selection holds it.
    expect(toggleRowSelection({ [near.key]: nearRow }, far, true)).toEqual({
      [near.key]: nearRow,
      [far.key]: farRow,
    });
  });

  it("drops an unticked row and its record", () => {
    expect(
      toggleRowSelection({ [near.key]: nearRow, [far.key]: farRow }, near, false),
    ).toEqual({ [far.key]: farRow });
  });

  it("returns the same object when nothing changes", () => {
    const current = { [near.key]: nearRow };
    expect(toggleRowSelection(current, near, true)).toBe(current);
    expect(toggleRowSelection({}, far, false)).toEqual({});
  });
});

describe("rowsToCsv", () => {
  it("writes the given columns in order and quotes separators", () => {
    expect(
      rowsToCsv(
        [
          { t: 1, value: 4.5, note: "a,b" },
          { t: 2, value: null, note: 'say "hi"' },
        ],
        ["t", "note"],
      ),
    ).toBe(["t,note", '1,"a,b"', '2,"say ""hi"""'].join("\n"));
  });
});
