// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import {
  RunSequence,
  buildBlockQuery,
  buildMaterializeQuery,
  canUseRowNumber,
  countFromBlock,
  loadDuckDbBlock,
  loadDuckDbCount,
  resolveCountCacheKey,
  shouldMaterialize,
  type DuckDbBatch,
  type DuckDbParquetSource,
  type DuckDbQuerySender,
} from "./useDuckDbTable";

const TABLE: DuckDbParquetSource = {
  store: { id: "store-1" },
  columns: [{ name: "id" }, { name: "label" }],
};
const PARQUET_URL = "s3://bucket/table.parquet";

// A connection whose `send` yields one batch per statement, recording every
// statement so a test can count the scans a load actually issued.
const mockConnection = (rowsFor: (sql: string) => unknown[]) => {
  const sent: string[] = [];
  const connection: DuckDbQuerySender = {
    send: vi.fn(async (sql: string) => {
      sent.push(sql);
      const batch: DuckDbBatch = { toArray: () => rowsFor(sql) };
      return (async function* () {
        yield batch;
      })();
    }),
  };
  return { connection, sent };
};

const rowsFor = (sql: string) =>
  sql.startsWith("SELECT COUNT(*)")
    ? [{ total_row_count: 42n }]
    : [{ id: 1n, label: "a" }, { id: 2n, label: "b" }];

describe("RunSequence", () => {
  it("only the latest ticket is current", () => {
    const runs = new RunSequence();
    const first = runs.begin();
    expect(runs.isCurrent(first)).toBe(true);

    const second = runs.begin();
    expect(runs.isCurrent(first)).toBe(false);
    expect(runs.isCurrent(second)).toBe(true);
  });
});

describe("resolveCountCacheKey", () => {
  it("changes with search and column filters but not with the block or sort", () => {
    const base = resolveCountCacheKey(TABLE, PARQUET_URL, "", {});
    expect(resolveCountCacheKey(TABLE, PARQUET_URL, "", {})).toBe(base);
    expect(resolveCountCacheKey(TABLE, PARQUET_URL, "x", {})).not.toBe(base);
    expect(
      resolveCountCacheKey(TABLE, PARQUET_URL, "", {
        label: { kind: "values", column: "label", values: ["b"] },
      }),
    ).not.toBe(base);
    expect(resolveCountCacheKey(TABLE, "s3://other", "", {})).not.toBe(base);
  });
});

const PLAN = { table: TABLE, parquetUrl: PARQUET_URL, search: "", columnFilters: {}, sorting: [] };
const SOURCE = `read_parquet('${PARQUET_URL}', file_row_number = true)`;

describe("buildBlockQuery", () => {
  it("reads a natural-order block by file_row_number, never by OFFSET", () => {
    expect(buildBlockQuery(PLAN, 3, 256)).toBe(
      `SELECT * EXCLUDE (file_row_number) FROM ${SOURCE} WHERE file_row_number >= 768 AND file_row_number < 1024 ORDER BY file_row_number`,
    );
  });

  it("sorts with file_row_number as the tie-breaker and pages with OFFSET", () => {
    expect(buildBlockQuery({ ...PLAN, sorting: [{ id: "label", desc: true }] }, 3, 256)).toBe(
      `SELECT * EXCLUDE (file_row_number) FROM ${SOURCE} ORDER BY "label" DESC, file_row_number LIMIT 256 OFFSET 768`,
    );
  });

  it("streams a filtered, unsorted block in file order (no ORDER BY to force a full scan)", () => {
    const sql = buildBlockQuery({ ...PLAN, search: "needle" }, 1, 256);
    expect(sql).toContain("ILIKE '%needle%'");
    expect(sql).not.toContain("ORDER BY");
    expect(sql).toMatch(/LIMIT 256 OFFSET 256$/);
  });

  it("reads a materialized view by its row number", () => {
    expect(buildBlockQuery({ ...PLAN, sorting: [{ id: "id", desc: false }] }, 2, 256, true)).toBe(
      "SELECT * EXCLUDE (__rn, file_row_number) FROM __orkestrator_table_view WHERE __rn >= 512 AND __rn < 768 ORDER BY __rn",
    );
  });

  it("falls back to plain OFFSET reads when the parquet has its own file_row_number column", () => {
    const table = { ...TABLE, columns: [...TABLE.columns, { name: "file_row_number" }] };
    expect(canUseRowNumber(table)).toBe(false);
    expect(buildBlockQuery({ ...PLAN, table }, 2, 256)).toBe(
      `SELECT * FROM read_parquet('${PARQUET_URL}') LIMIT 256 OFFSET 512`,
    );
  });
});

describe("buildMaterializeQuery", () => {
  it("numbers the view in the order its blocks read it", () => {
    expect(
      buildMaterializeQuery({ ...PLAN, search: "x", sorting: [{ id: "label", desc: false }] }),
    ).toMatch(
      /^CREATE OR REPLACE TEMP TABLE __orkestrator_table_view AS SELECT \*, \(row_number\(\) OVER \(ORDER BY "label" ASC, file_row_number\) - 1\) AS __rn FROM read_parquet\('s3:\/\/bucket\/table\.parquet', file_row_number = true\) WHERE /,
    );
  });
});

describe("shouldMaterialize", () => {
  const sorted = { ...PLAN, sorting: [{ id: "label", desc: false }] };

  it("materializes a slow deep block of a sorted view", () => {
    expect(shouldMaterialize({ view: sorted, block: 5, tookMs: 400, count: 100_000 })).toBe(true);
  });

  it("leaves fast blocks, the first block, natural order and unknown or huge counts alone", () => {
    expect(shouldMaterialize({ view: sorted, block: 5, tookMs: 50, count: 100_000 })).toBe(false);
    expect(shouldMaterialize({ view: sorted, block: 0, tookMs: 400, count: 100_000 })).toBe(false);
    expect(shouldMaterialize({ view: PLAN, block: 5, tookMs: 400, count: 100_000 })).toBe(false);
    expect(shouldMaterialize({ view: sorted, block: 5, tookMs: 400, count: null })).toBe(false);
    expect(shouldMaterialize({ view: sorted, block: 5, tookMs: 400, count: 50_000_000 })).toBe(false);
  });
});

describe("countFromBlock", () => {
  it("learns the size from a short block", () => {
    expect(countFromBlock(0, 10)).toBe(10);
    expect(countFromBlock(0, 0)).toBe(0);
    expect(countFromBlock(3, 17)).toBe(3 * 256 + 17);
  });

  it("learns nothing from a full block or an empty block past the end", () => {
    expect(countFromBlock(2, 256)).toBeNull();
    expect(countFromBlock(4, 0)).toBeNull();
  });
});

describe("loaders", () => {
  it("loads a block, normalizing bigints", async () => {
    const { connection, sent } = mockConnection(rowsFor);
    const rows = await loadDuckDbBlock({ connection, plan: PLAN, block: 0 });

    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("file_row_number >= 0 AND file_row_number < 256");
    expect(rows).toEqual([
      { id: 1, label: "a" },
      { id: 2, label: "b" },
    ]);
  });

  it("counts the filtered view", async () => {
    const { connection, sent } = mockConnection(rowsFor);
    const count = await loadDuckDbCount({ connection, plan: { ...PLAN, search: "needle" } });

    expect(count).toBe(42);
    expect(sent[0]).toMatch(/^SELECT COUNT\(\*\)/);
    expect(sent[0]).toContain("ILIKE '%needle%'");
  });
});
