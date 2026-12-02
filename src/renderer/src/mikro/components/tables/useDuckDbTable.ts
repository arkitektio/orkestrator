import type { SortingState } from "@tanstack/react-table";
import type * as duckdb from "@duckdb/duckdb-wasm";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  ensureHttpfs,
  getDuckDb,
  resolveDuckDbEndpoint,
} from "@/mikro/lib/duckdb/duckdb";
// Re-exported for the existing consumers of this module's singletons
// (scene mesh collections, attribute lookup engine wiring).
export { ensureHttpfs, getDuckDb, resolveDuckDbEndpoint } from "@/mikro/lib/duckdb/duckdb";

import {
  useRequestParquetAccessMutation,
  useRequestGeneralParquetAccessMutation,
} from "@/mikro/api/graphql";
import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { filterPredicates, type TableColumnFilters } from "./tableFilters";
import {
  BLOCK_SIZE,
  type BlockSpan,
  TableBlockStore,
  blockSpan,
  isBlockNear,
  wantedBlocks,
} from "./tableBlocks";

// The minimal shape the DuckDB reader needs from a parquet-backed model: a
// ParquetStore id to request an access grant against, and the declared column
// names to build search/filter/export SQL. Both `Table` and `TableDataset`
// satisfy this, so the hook backs either.
export type DuckDbParquetSource = {
  store: { id: string };
  columns: { name: string }[];
  /** The row count the server read off the parquet's footer, when it did: the
   *  unfiltered count, so the loader need not scan for it. */
  rowCount?: number | null;
};

// The grid's per-column filters (a range, or values to keep or drop); see
// `tableFilters.ts` for the SQL each compiles to.
export type DuckDbColumnFilters = TableColumnFilters;

export type DuckDbHistogramBucket = {
  value: string;
  count: number;
};

type CachedGrant = {
  storeId: string;
  accessKey: string;
  secretKey: string;
  sessionToken: string;
  region: string;
  bucket: string;
  key: string;
  expiresAt: number;
};

// How long a keystroke in the global search sits before it reaches DuckDB.
// A search is a first block plus a full COUNT scan, so typing must not fan
// out into one pair per character.
const SEARCH_DEBOUNCE_MS = 200;

const escapeSqlIdentifier = (value: string) =>
  `"${value.replaceAll('"', '""')}"`;

const escapeSqlLiteral = (value: string) =>
  `'${value.replaceAll("'", "''")}'`;

const resolveParquetUrl = (grant: CachedGrant) =>
  `s3://${grant.bucket}/${grant.key}`;

// CORS gotcha (dev / any browser origin): DuckDB-WASM's httpfs cannot set the
// forbidden `Host`/`User-Agent` request headers, so it rewrites them to
// `X-Host-Override` / `X-user-agent` on every S3 range request it makes below.
// The browser then lists `x-host-override` in the preflight's
// `Access-Control-Request-Headers`, and the datalayer's S3/MinIO endpoint must
// echo it back in `Access-Control-Allow-Headers` (plus `Range`, `Authorization`,
// the `x-amz-*` signing headers, and GET/HEAD) or the read is blocked with
// "Request header field x-host-override is not allowed". Wildcarding
// `AllowedHeaders: ["*"]` on the bucket CORS is the standard fix. This only
// bites from an http(s) origin like the Vite dev server; the packaged Electron
// app does not enforce CORS the same way.
const buildCreateSecretQuery = (
  grant: CachedGrant,
  datalayerEndpoint?: string,
) => {
  const duckDbEndpoint = resolveDuckDbEndpoint(datalayerEndpoint);
  const secretOptions = [
    "TYPE s3",
    "PROVIDER config",
    `KEY_ID ${escapeSqlLiteral(grant.accessKey)}`,
    `SECRET ${escapeSqlLiteral(grant.secretKey)}`,
    `SESSION_TOKEN ${escapeSqlLiteral(grant.sessionToken)}`,
    `REGION ${escapeSqlLiteral(grant.region)}`,
  ];

  if (duckDbEndpoint) {
    secretOptions.push(`ENDPOINT ${escapeSqlLiteral(duckDbEndpoint.endpoint)}`);
    secretOptions.push(`URL_STYLE ${escapeSqlLiteral("path")}`);
    secretOptions.push(
      `USE_SSL ${escapeSqlLiteral(duckDbEndpoint.useSsl ? "true" : "false")}`,
    );
  }

  return [
    "CREATE OR REPLACE SECRET parquet_access (",
    secretOptions.join(",\n"),
    ")",
  ].join("\n");
};

const resolveHistogramValueExpression = (columnName: string) => {
  const identifier = escapeSqlIdentifier(columnName);
  return `COALESCE(TRY_CAST(${identifier} AS VARCHAR), '(null)')`;
};

const normalizeValue = (value: unknown): unknown => {
  if (typeof value === "bigint") {
    const asNumber = Number(value);
    return Number.isSafeInteger(asNumber) ? asNumber : value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((entry) => normalizeValue(entry));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        normalizeValue(entry),
      ]),
    );
  }

  return value;
};

const rowToRecord = (row: unknown): Record<string, unknown> => {
  if (
    row &&
    typeof row === "object" &&
    "toJSON" in row &&
    typeof row.toJSON === "function"
  ) {
    return normalizeValue(row.toJSON()) as Record<string, unknown>;
  }

  return normalizeValue((row ?? {}) as Record<string, unknown>) as Record<
    string,
    unknown
  >;
};

const buildSearchClause = (table: DuckDbParquetSource, search: string) => {
  const trimmedSearch = search.trim();
  if (!trimmedSearch) {
    return "";
  }

  const escapedSearch = escapeSqlLiteral(`%${trimmedSearch}%`);
  const searchableColumns = table.columns.map(
    (column) =>
      `TRY_CAST(${escapeSqlIdentifier(column.name)} AS VARCHAR) ILIKE ${escapedSearch}`,
  );

  return searchableColumns.length
    ? `WHERE (${searchableColumns.join(" OR ")})`
    : "";
};

const buildWhereClause = (
  table: DuckDbParquetSource,
  search: string,
  columnFilters: DuckDbColumnFilters,
) => {
  const predicates: string[] = [];
  const globalSearchClause = buildSearchClause(table, search);

  if (globalSearchClause) {
    predicates.push(globalSearchClause.replace(/^WHERE\s+/u, ""));
  }

  predicates.push(...filterPredicates(columnFilters));

  return predicates.length ? `WHERE ${predicates.join(" AND ")}` : "";
};

const buildSortingClause = (sorting: SortingState) => {
  if (!sorting.length) {
    return "";
  }

  return `ORDER BY ${sorting
    .map(
      (entry) =>
        `${escapeSqlIdentifier(entry.id)} ${entry.desc ? "DESC" : "ASC"}`,
    )
    .join(", ")}`;
};

const buildCountQuery = (
  table: DuckDbParquetSource,
  parquetUrl: string,
  search: string,
  columnFilters: DuckDbColumnFilters,
) => {
  const fromClause = `FROM read_parquet(${escapeSqlLiteral(parquetUrl)})`;
  const whereClause = buildWhereClause(table, search, columnFilters);
  return `SELECT COUNT(*) AS total_row_count ${fromClause} ${whereClause}`;
};

// ---------------------------------------------------------------------------
// Block queries
//
// The grid asks for rows in blocks of `BLOCK_SIZE` (see `tableBlocks.ts`), and
// how a block is read depends on the view, because the cheap way differs:
//
// - Natural order (no search, no filter, no sort): by `file_row_number`.
//   DuckDB pushes a range on it into the parquet scan and skips every row
//   group outside it, so block 4,000 costs what block 0 costs. `OFFSET` would
//   read (over S3: download) everything before it.
// - Searched, filtered or sorted: `LIMIT … OFFSET …`, which re-runs the filter
//   and the sort for every block. Fine near the top; slow deep into a big
//   table. So when a deep block turns out slow, the view is materialized once
//   into a temp table numbered in view order (`__rn`), and every later block
//   is a range read on that.
//
// A sort breaks ties by `file_row_number`, so two blocks of the same sort can
// never both hold (or both miss) a row that ties with its neighbours, and the
// materialized numbering agrees with the blocks read before it.
// ---------------------------------------------------------------------------

const ROW_NUMBER_COLUMN = "file_row_number";
const VIEW_TABLE = "__orkestrator_table_view";
const VIEW_ROW_COLUMN = "__rn";

/** The question a block answers, minus where the parquet lives. */
export type TableViewSpec = {
  table: DuckDbParquetSource;
  search: string;
  columnFilters: DuckDbColumnFilters;
  sorting: SortingState;
};

export type TableViewPlan = TableViewSpec & { parquetUrl: string };

/**
 * The tie-breaker (and the natural-order range read) needs DuckDB's virtual
 * `file_row_number`, which a parquet with a column of that name would shadow.
 */
export const canUseRowNumber = (table: DuckDbParquetSource) =>
  !table.columns.some(
    (column) => column.name === ROW_NUMBER_COLUMN || column.name === VIEW_ROW_COLUMN,
  );

/** No search, no filter, no sort: the parquet's own row order. */
export const isNaturalOrder = (view: TableViewSpec) =>
  view.sorting.length === 0 &&
  buildWhereClause(view.table, view.search, view.columnFilters) === "";

const parquetSource = (parquetUrl: string, withRowNumber: boolean) =>
  withRowNumber
    ? `read_parquet(${escapeSqlLiteral(parquetUrl)}, ${ROW_NUMBER_COLUMN} = true)`
    : `read_parquet(${escapeSqlLiteral(parquetUrl)})`;

const orderTerms = (sorting: SortingState, withRowNumber: boolean) => [
  ...sorting.map(
    (entry) => `${escapeSqlIdentifier(entry.id)} ${entry.desc ? "DESC" : "ASC"}`,
  ),
  ...(withRowNumber ? [ROW_NUMBER_COLUMN] : []),
];

/** The SQL that reads one block of the view. */
export const buildBlockQuery = (
  plan: TableViewPlan,
  block: number,
  blockSize: number,
  materialized = false,
) => {
  const withRowNumber = canUseRowNumber(plan.table);
  const start = block * blockSize;
  const end = start + blockSize;

  if (materialized) {
    const excluded = [VIEW_ROW_COLUMN, ...(withRowNumber ? [ROW_NUMBER_COLUMN] : [])];
    return [
      `SELECT * EXCLUDE (${excluded.join(", ")}) FROM ${VIEW_TABLE}`,
      `WHERE ${VIEW_ROW_COLUMN} >= ${start} AND ${VIEW_ROW_COLUMN} < ${end}`,
      `ORDER BY ${VIEW_ROW_COLUMN}`,
    ].join(" ");
  }

  if (withRowNumber && isNaturalOrder(plan)) {
    return [
      `SELECT * EXCLUDE (${ROW_NUMBER_COLUMN}) FROM ${parquetSource(plan.parquetUrl, true)}`,
      `WHERE ${ROW_NUMBER_COLUMN} >= ${start} AND ${ROW_NUMBER_COLUMN} < ${end}`,
      `ORDER BY ${ROW_NUMBER_COLUMN}`,
    ].join(" ");
  }

  // Unsorted, the scan streams in file order and stops at the LIMIT; an
  // ORDER BY on the row number would turn that into a full scan per block.
  const terms = plan.sorting.length ? orderTerms(plan.sorting, withRowNumber) : [];
  return [
    withRowNumber
      ? `SELECT * EXCLUDE (${ROW_NUMBER_COLUMN})`
      : "SELECT *",
    `FROM ${parquetSource(plan.parquetUrl, withRowNumber)}`,
    buildWhereClause(plan.table, plan.search, plan.columnFilters),
    terms.length ? `ORDER BY ${terms.join(", ")}` : "",
    `LIMIT ${blockSize}`,
    `OFFSET ${start}`,
  ]
    .filter(Boolean)
    .join(" ");
};

/** Copy the view, numbered in its order, into a temp table on the connection. */
export const buildMaterializeQuery = (plan: TableViewPlan) => {
  const withRowNumber = canUseRowNumber(plan.table);
  const terms = orderTerms(plan.sorting, withRowNumber);
  const window = terms.length ? `ORDER BY ${terms.join(", ")}` : "";
  return [
    `CREATE OR REPLACE TEMP TABLE ${VIEW_TABLE} AS`,
    `SELECT *, (row_number() OVER (${window}) - 1) AS ${VIEW_ROW_COLUMN}`,
    `FROM ${parquetSource(plan.parquetUrl, withRowNumber)}`,
    buildWhereClause(plan.table, plan.search, plan.columnFilters),
  ]
    .filter(Boolean)
    .join(" ");
};

export const DROP_VIEW_QUERY = `DROP TABLE IF EXISTS ${VIEW_TABLE}`;

/** A deep block slower than this makes the view worth materializing. */
export const MATERIALIZE_AFTER_MS = 200;

/**
 * Cells (rows × columns) a materialized view may hold: about 160 MB of
 * doubles, well inside what the WASM heap can spare. Past it the view stays
 * on `OFFSET` reads.
 */
export const MATERIALIZE_CELL_CAP = 20_000_000;

export const shouldMaterialize = ({
  view,
  block,
  tookMs,
  count,
}: {
  view: TableViewSpec;
  block: number;
  tookMs: number;
  count: number | null;
}) =>
  block > 0 &&
  tookMs > MATERIALIZE_AFTER_MS &&
  !isNaturalOrder(view) &&
  count !== null &&
  count * Math.max(1, view.table.columns.length) <= MATERIALIZE_CELL_CAP;

const buildExportQuery = (
  table: DuckDbParquetSource,
  parquetUrl: string,
  search: string,
  columnFilters: DuckDbColumnFilters,
  sorting: SortingState,
  selectedColumns?: string[],
) => {
  const fromClause = `FROM read_parquet(${escapeSqlLiteral(parquetUrl)})`;
  const whereClause = buildWhereClause(table, search, columnFilters);
  const sortingClause = buildSortingClause(sorting);
  const availableColumns = new Set(table.columns.map((column) => column.name));
  const exportColumns =
    selectedColumns?.filter((columnName) => availableColumns.has(columnName)) ??
    table.columns.map((column) => column.name);

  return [
    `SELECT ${exportColumns.map((columnName) => escapeSqlIdentifier(columnName)).join(", ")}`,
    fromClause,
    whereClause,
    sortingClause,
  ]
    .filter(Boolean)
    .join(" ");
};

const escapeCsvValue = (value: unknown) => {
  const normalized = normalizeValue(value);
  const text = normalized == null ? "" : String(normalized);

  if (
    text.includes(",") ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r")
  ) {
    return `"${text.replaceAll('"', '""')}"`;
  }

  return text;
};

// Shared by the hook's own full-table export and by callers that already hold
// the rows they want to write (a selection kept in component state), so both
// paths quote and order cells identically.
export const rowsToCsv = (
  rows: Record<string, unknown>[],
  columns: string[],
) => {
  const headerRow = columns
    .map((columnName) => escapeCsvValue(columnName))
    .join(",");
  const csvRows = rows.map((row) =>
    columns.map((columnName) => escapeCsvValue(row[columnName])).join(","),
  );

  return [headerRow, ...csvRows].join("\n");
};

const buildHistogramQuery = (
  table: DuckDbParquetSource,
  parquetUrl: string,
  search: string,
  columnFilters: DuckDbColumnFilters,
  columnName: string,
  limit: number,
) => {
  const fromClause = `FROM read_parquet(${escapeSqlLiteral(parquetUrl)})`;
  const whereClause = buildWhereClause(table, search, columnFilters);
  const valueExpression = resolveHistogramValueExpression(columnName);

  return [
    `SELECT ${valueExpression} AS histogram_value, COUNT(*) AS histogram_count`,
    fromClause,
    whereClause,
    `GROUP BY ${valueExpression}`,
    "ORDER BY histogram_count DESC, histogram_value ASC",
    `LIMIT ${limit}`,
  ]
    .filter(Boolean)
    .join(" ");
};

// ---------------------------------------------------------------------------
// Pure load machinery — no React, no DuckDB import, so it is unit-testable
// against a mocked connection.
// ---------------------------------------------------------------------------

// Every view takes a ticket; only the holder of the latest ticket may publish
// its result. Work for a superseded view (the search, a filter or the sort
// moved while it was queued or scanning) drops its result on the floor
// instead of racing the newer view for the store.
export class RunSequence {
  private latest = 0;

  begin(): number {
    this.latest += 1;
    return this.latest;
  }

  isCurrent(id: number): boolean {
    return id === this.latest;
  }
}

/**
 * What a view's COUNT(*) is cached under. The count SQL text encodes the
 * parquet, the searchable columns, the search and the column filters — and
 * nothing else — so a sort change keeps the count and skips the scan.
 */
export const resolveCountCacheKey = (
  table: DuckDbParquetSource,
  parquetUrl: string,
  search: string,
  columnFilters: DuckDbColumnFilters,
) => buildCountQuery(table, parquetUrl, search, columnFilters);

export type DuckDbBatch = { toArray(): unknown[] };

// The slice of `AsyncDuckDBConnection` the loader uses. Everything the grid
// runs goes through `send()` rather than `query()` on purpose: `query()` is one
// blocking RUN_QUERY task inside the worker, which `cancelSent()` cannot reach,
// whereas `send()` polls the pending query one task at a time and a cancel
// message slips in between polls. That is what makes a superseded view's scan
// (or materialization) actually stop instead of merely being ignored.
export type DuckDbQuerySender = {
  send(text: string): Promise<AsyncIterable<DuckDbBatch>>;
};

const collectRows = async (sender: DuckDbQuerySender, sql: string) => {
  const reader = await sender.send(sql);
  const rows: Record<string, unknown>[] = [];

  // The reader must be drained fully before the next statement is sent on
  // the same connection; a half-read result would be clobbered by it.
  for await (const batch of reader) {
    for (const row of batch.toArray()) {
      rows.push(rowToRecord(row));
    }
  }

  return rows;
};

/** One block of the view's rows. */
export const loadDuckDbBlock = ({
  connection,
  plan,
  block,
  blockSize = BLOCK_SIZE,
  materialized = false,
}: {
  connection: DuckDbQuerySender;
  plan: TableViewPlan;
  block: number;
  blockSize?: number;
  materialized?: boolean;
}) => collectRows(connection, buildBlockQuery(plan, block, blockSize, materialized));

/** How many rows the view holds: a full scan, so only when nothing cheaper knows. */
export const loadDuckDbCount = async ({
  connection,
  plan,
}: {
  connection: DuckDbQuerySender;
  plan: TableViewPlan;
}) => {
  const [countRow] = await collectRows(
    connection,
    buildCountQuery(plan.table, plan.parquetUrl, plan.search, plan.columnFilters),
  );
  return Number(countRow?.total_row_count ?? 0);
};

/**
 * The row count a block itself proves: a block shorter than a full one is
 * the last, so the view ends inside it. `null` when it proves nothing (a
 * full block, or an empty block past the end of a result of unknown size).
 */
export const countFromBlock = (block: number, rows: number, blockSize = BLOCK_SIZE) =>
  rows < blockSize && (rows > 0 || block === 0) ? block * blockSize + rows : null;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

type LiveConnection = {
  connection: duckdb.AsyncDuckDBConnection;
  // What the connection was set up for; a different grant or endpoint means
  // the secret it carries is wrong and it must be rebuilt.
  identity: string;
  parquetUrl: string;
};

const resolveConnectionIdentity = (
  grant: CachedGrant,
  datalayerEndpoint?: string,
) =>
  [
    grant.bucket,
    grant.key,
    grant.accessKey,
    grant.sessionToken,
    datalayerEndpoint ?? "",
  ].join("|");

const closeQuietly = (connection: duckdb.AsyncDuckDBConnection) =>
  connection.close().catch(() => undefined);

// Every block is a fresh query on the same file, so the footer (schema, row
// group stats) and the bytes already read are worth keeping between them.
// Each is tried on its own: a DuckDB build that lacks one setting must not
// lose the others, and none of them is needed for correctness.
const CACHE_SETTINGS = [
  "SET enable_http_metadata_cache = true",
  "SET enable_object_cache = true",
  "SET enable_external_file_cache = true",
];

const applyCacheSettings = async (connection: duckdb.AsyncDuckDBConnection) => {
  for (const setting of CACHE_SETTINGS) {
    await connection.query(setting).catch(() => undefined);
  }
};

/** Everything about the current view the loaders read at run time. */
type ViewRun = {
  gen: number;
  key: string;
  spec: TableViewSpec;
  countKey: string;
  /** The view's row count once known (footer, cache, a short block or COUNT). */
  count: number | null;
  /** Block 0 has landed: the store now holds this view's rows. */
  ready: boolean;
  furthestBlock: number;
  materialized: "none" | "pending" | "ready" | "failed";
  /** Blocks queued or running for this view. */
  pending: Set<number>;
  /** When each failed block failed: retried after `BLOCK_RETRY_MS`, not on every scroll. */
  failed: Map<number, number>;
};

export type TableViewState = {
  /** The view the store's rows belong to; changes when block 0 of a new one lands. */
  viewKey: string | null;
  totalRowCount: number;
  /** False while the size is still an estimate (a filtered view's COUNT has not answered). */
  countKnown: boolean;
  /** No rows of the current view yet: the first block of a new search, filter or sort is running. */
  loading: boolean;
  error: Error | null;
};

export type DuckDbTableResult = TableViewState & {
  store: TableBlockStore;
  /** Report the rows `[start, end)` on screen; fetches what they need. */
  ensureRange: (start: number, end: number) => void;
  loadColumnHistogram: (
    columnName: string,
    limit?: number,
  ) => Promise<DuckDbHistogramBucket[]>;
  exportAsCsv: (selectedColumns?: string[]) => Promise<string>;
};

const viewKeyOf = (spec: TableViewSpec) =>
  [
    spec.table.store.id,
    spec.table.columns.map((column) => column.name).join(","),
    resolveCountCacheKey(spec.table, "", spec.search, spec.columnFilters),
    buildSortingClause(spec.sorting),
  ].join("\u0001");

/** How long a block that failed waits before a scroll may ask for it again. */
const BLOCK_RETRY_MS = 5_000;

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

export const useDuckDbTable = ({
  table,
  sorting,
  search,
  columnFilters,
  rowKey,
}: {
  table: DuckDbParquetSource;
  sorting: SortingState;
  search: string;
  columnFilters: DuckDbColumnFilters;
  /** A row's value key (`resolveRowKey`), computed once per row as its block lands. */
  rowKey: (row: Record<string, unknown>) => string;
}): DuckDbTableResult => {
  const [requestParquetAccess] = useRequestParquetAccessMutation();
  const [requestGeneralParquetAccess] = useRequestGeneralParquetAccessMutation();
  const grantRef = useRef<CachedGrant | null>(null);
  const datalayer = useDatalayerEndpoint();
  const [store] = useState(() => new TableBlockStore());
  const [state, setState] = useState<TableViewState>({
    viewKey: null,
    totalRowCount: 0,
    countKnown: false,
    loading: true,
    error: null,
  });

  // The input stays bound to the raw `search`; DuckDB only sees it once the
  // user pauses.
  const debouncedSearch = useDebounce(search, SEARCH_DEBOUNCE_MS);

  // Read when a block lands, not during render.
  const rowKeyRef = useRef(rowKey);
  useEffect(() => {
    rowKeyRef.current = rowKey;
  }, [rowKey]);

  // One connection for the hook's lifetime. httpfs + the S3 secret are set up
  // once per grant instead of once per query, and the connection is rebuilt
  // only when the grant (or datalayer endpoint) it was built for changes.
  const liveRef = useRef<LiveConnection | null>(null);
  const openingRef = useRef<Promise<LiveConnection> | null>(null);
  const disposedRef = useRef(false);
  // A single DuckDB connection is a single statement stream: everything that
  // touches it (blocks, counts, materialization, histograms, exports) is
  // chained here so two results can never interleave.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [runs] = useState(() => new RunSequence());
  const inFlightRef = useRef(false);
  const countCacheRef = useRef(new Map<string, number>());
  const viewRef = useRef<ViewRun | null>(null);
  const wantedRef = useRef<BlockSpan>({ first: 0, last: 0 });
  const directionRef = useRef<-1 | 0 | 1>(1);

  const ensureGrant = useCallback(async () => {
    const cachedGrant = grantRef.current;
    if (
      cachedGrant &&
      cachedGrant.storeId === table.store.id &&
      cachedGrant.expiresAt > Date.now() + 30_000
    ) {
      return cachedGrant;
    }

    const [parquetResponse, generalResponse] = await Promise.all([
      requestParquetAccess({
        variables: { input: { storeId: table.store.id } },
      }),
      requestGeneralParquetAccess({
        variables: { input: {} },
      }),
    ]);
    const parquetGrant = parquetResponse.data?.requestParquetAccess;
    const generalGrant = generalResponse.data?.requestGeneralParquetAccess;

    if (!parquetGrant) {
      throw new Error("Failed to request parquet access");
    }

    if (!generalGrant) {
      throw new Error("Failed to request general parquet access");
    }

    const resolvedGrant: CachedGrant = {
      storeId: table.store.id,
      accessKey: parquetGrant.accessKey,
      secretKey: parquetGrant.secretKey,
      sessionToken: parquetGrant.sessionToken,
      region: generalGrant.region,
      bucket: parquetGrant.bucket,
      key: parquetGrant.key,
      expiresAt: Date.now() + parquetGrant.expiresIn * 1000,
    };

    grantRef.current = resolvedGrant;
    return resolvedGrant;
  }, [requestGeneralParquetAccess, requestParquetAccess, table.store.id]);

  const acquireConnection = useCallback(async (): Promise<LiveConnection> => {
    const grant = await ensureGrant();
    const identity = resolveConnectionIdentity(grant, datalayer);

    const live = liveRef.current;
    if (live && live.identity === identity) {
      return live;
    }

    const opening = openingRef.current;
    if (opening) {
      const opened = await opening.catch(() => null);
      if (opened && opened.identity === identity) {
        return opened;
      }
    }

    const nextOpening = (async () => {
      const stale = liveRef.current;
      liveRef.current = null;
      if (stale) {
        await closeQuietly(stale.connection);
        // Its temp table went with it.
        if (viewRef.current && viewRef.current.materialized === "ready") {
          viewRef.current.materialized = "none";
        }
      }

      const db = await getDuckDb();
      const connection = await db.connect();
      try {
        await ensureHttpfs(connection);
        await connection.query(buildCreateSecretQuery(grant, datalayer));
        await applyCacheSettings(connection);
      } catch (error) {
        await closeQuietly(connection);
        throw error;
      }

      if (disposedRef.current) {
        await closeQuietly(connection);
        throw new Error("DuckDB table unmounted while connecting");
      }

      const next: LiveConnection = {
        connection,
        identity,
        parquetUrl: resolveParquetUrl(grant),
      };
      liveRef.current = next;
      return next;
    })();

    openingRef.current = nextOpening;
    try {
      return await nextOpening;
    } finally {
      if (openingRef.current === nextOpening) {
        openingRef.current = null;
      }
    }
  }, [datalayer, ensureGrant]);

  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const next = queueRef.current.catch(() => undefined).then(task);
    queueRef.current = next;
    return next;
  }, []);

  // Runs a grid query on the connection, marked in flight so a newer view
  // can cancel it.
  const runOnConnection = useCallback(
    async <T,>(work: (connection: DuckDbQuerySender, parquetUrl: string) => Promise<T>) => {
      const { connection, parquetUrl } = await acquireConnection();
      inFlightRef.current = true;
      try {
        return await work(connection, parquetUrl);
      } finally {
        inFlightRef.current = false;
      }
    },
    [acquireConnection],
  );

  useEffect(() => {
    disposedRef.current = false;

    return () => {
      disposedRef.current = true;
      const live = liveRef.current;
      liveRef.current = null;
      if (!live) {
        return;
      }

      // Abort whatever is scanning, then close once the queue has drained so
      // no task is left holding a closed connection (the temp table, if any,
      // goes with the connection).
      void live.connection.cancelSent().catch(() => undefined);
      void queueRef.current
        .catch(() => undefined)
        .then(() => closeQuietly(live.connection));
    };
  }, []);

  /** Push the current view's size and status to React. */
  const publish = useCallback((view: ViewRun, error: Error | null = null) => {
    const estimate = (view.furthestBlock + 2) * BLOCK_SIZE;
    setState({
      viewKey: view.key,
      totalRowCount: view.count ?? estimate,
      countKnown: view.count !== null,
      loading: false,
      error,
    });
  }, []);

  const learnCount = useCallback((view: ViewRun, count: number) => {
    view.count = count;
    countCacheRef.current.set(view.countKey, count);
  }, []);

  const queueCount = useCallback(
    (view: ViewRun) => {
      void enqueue(async () => {
        if (!runs.isCurrent(view.gen) || view.count !== null) return;
        try {
          const count = await runOnConnection((connection, parquetUrl) =>
            loadDuckDbCount({ connection, plan: { ...view.spec, parquetUrl } }),
          );
          if (!runs.isCurrent(view.gen)) return;
          learnCount(view, count);
          publish(view);
        } catch (error) {
          if (!runs.isCurrent(view.gen)) return;
          publish(view, toError(error));
        }
      });
    },
    [enqueue, learnCount, publish, runOnConnection, runs],
  );

  const queueMaterialize = useCallback(
    (view: ViewRun) => {
      view.materialized = "pending";
      void enqueue(async () => {
        if (!runs.isCurrent(view.gen)) return;
        try {
          await runOnConnection(async (connection, parquetUrl) => {
            await collectRows(connection, buildMaterializeQuery({ ...view.spec, parquetUrl }));
            // A newer view arrived while this copied: it is nobody's now.
            if (!runs.isCurrent(view.gen)) {
              await collectRows(connection, DROP_VIEW_QUERY);
            }
          });
          if (runs.isCurrent(view.gen)) view.materialized = "ready";
        } catch {
          // Too big for the heap, cancelled, …: the view keeps reading blocks
          // with OFFSET, which is slower but correct.
          if (runs.isCurrent(view.gen)) view.materialized = "failed";
        }
      });
    },
    [enqueue, runOnConnection, runs],
  );

  const fetchBlock = useCallback(
    (view: ViewRun, block: number) => {
      if (view.pending.has(block)) return;
      const failedAt = view.failed.get(block);
      if (failedAt !== undefined && performance.now() - failedAt < BLOCK_RETRY_MS) return;
      if (view.ready && store.has(block)) return;

      view.pending.add(block);
      store.setPending(view.pending.size);

      void enqueue(async () => {
        try {
          if (!runs.isCurrent(view.gen)) return;
          // The reader has scrolled on: this block is no longer near what is
          // on screen, so skip the scan. It is fetched again if they return.
          if (view.ready && !isBlockNear(block, wantedRef.current)) return;

          const started = performance.now();
          let materialized = false;
          const records = await runOnConnection((connection, parquetUrl) => {
            // Read once the connection is in hand: acquiring it may have
            // rebuilt it (a refreshed grant), and the temp table with it.
            materialized = view.materialized === "ready";
            return loadDuckDbBlock({
              connection,
              plan: { ...view.spec, parquetUrl },
              block,
              materialized,
            });
          });
          const tookMs = performance.now() - started;
          if (!runs.isCurrent(view.gen)) return;

          if (!view.ready) {
            // The new view's first rows: only now do the old ones go, so a
            // sort or a filter never flashes an empty grid.
            store.clear();
            view.ready = true;
          }
          view.failed.delete(block);
          store.put(block, records, rowKeyRef.current);
          store.evict(wantedRef.current);
          view.furthestBlock = Math.max(view.furthestBlock, block);

          const proven = view.count === null ? countFromBlock(block, records.length) : null;
          if (proven !== null) learnCount(view, proven);

          // A filtered view's size: after its first rows, never before them.
          if (block === 0 && view.count === null) queueCount(view);
          if (block === 0 || proven !== null || view.count === null) publish(view);

          if (
            !materialized &&
            view.materialized === "none" &&
            shouldMaterialize({ view: view.spec, block, tookMs, count: view.count })
          ) {
            queueMaterialize(view);
          }
        } catch (error) {
          if (!runs.isCurrent(view.gen)) return;
          view.failed.set(block, performance.now());
          if (!view.ready) {
            store.clear();
            view.ready = true;
            view.count = 0;
            publish(view, toError(error));
          } else {
            publish(view, toError(error));
          }
        } finally {
          view.pending.delete(block);
          if (runs.isCurrent(view.gen)) store.setPending(view.pending.size);
        }
      });
    },
    [enqueue, learnCount, publish, queueCount, queueMaterialize, runOnConnection, runs, store],
  );

  // A new view (table, search, filter or sort): forget the old one's work and
  // start with its first block. The old rows stay on screen until it lands.
  useEffect(() => {
    const spec: TableViewSpec = { table, search: debouncedSearch, columnFilters, sorting };
    const previous = viewRef.current;
    const key = viewKeyOf(spec);
    // The same question again (a refetched fragment, a fresh filters object,
    // StrictMode's second run): keep the rows and the work already queued.
    if (previous && previous.key === key) {
      previous.spec = spec;
      return;
    }
    const gen = runs.begin();
    const countKey = [
      table.store.id,
      resolveCountCacheKey(table, "", debouncedSearch, columnFilters),
    ].join("\u0001");
    const unfiltered =
      buildWhereClause(table, debouncedSearch, columnFilters) === "";

    const view: ViewRun = {
      gen,
      key,
      spec,
      countKey,
      // Unfiltered, the footer's row count is the count: no scan.
      count:
        unfiltered && table.rowCount != null
          ? table.rowCount
          : (countCacheRef.current.get(countKey) ?? null),
      ready: false,
      furthestBlock: -1,
      materialized: "none",
      pending: new Set(),
      failed: new Map(),
    };
    viewRef.current = view;
    wantedRef.current = { first: 0, last: 0 };
    store.setPending(0);
    setState((current) => ({ ...current, loading: true, error: null }));

    void (async () => {
      // The old view may be mid-scan (or mid-copy) on the shared connection.
      // Ask DuckDB to abandon it so the queue reaches this view promptly.
      if (inFlightRef.current && liveRef.current) {
        await liveRef.current.connection.cancelSent().catch(() => undefined);
      }
      // Free the old view's copy; this view decides afresh whether it wants one.
      if (previous && previous.materialized !== "none" && previous.materialized !== "failed") {
        void enqueue(async () => {
          const live = liveRef.current;
          if (live) await collectRows(live.connection, DROP_VIEW_QUERY).catch(() => undefined);
        });
      }
      if (runs.isCurrent(gen)) fetchBlock(view, 0);
    })();
  }, [columnFilters, debouncedSearch, enqueue, fetchBlock, runs, sorting, store, table]);

  const ensureRange = useCallback(
    (start: number, end: number) => {
      const view = viewRef.current;
      // Until the view's first block lands the grid still shows the old
      // view's rows; their positions mean nothing to the new one.
      if (!view || !view.ready) return;

      const span = blockSpan(start, end);
      const previous = wantedRef.current;
      if (span.first > previous.first || span.last > previous.last) directionRef.current = 1;
      else if (span.first < previous.first || span.last < previous.last) directionRef.current = -1;
      wantedRef.current = span;

      const lastBlock =
        view.count !== null ? Math.max(0, Math.ceil(view.count / BLOCK_SIZE) - 1) : null;
      for (const block of wantedBlocks(span, directionRef.current, lastBlock)) {
        if (!store.has(block)) fetchBlock(view, block);
      }
      store.evict(span);
    },
    [fetchBlock, store],
  );

  const loadColumnHistogram = useCallback(
    async (columnName: string, limit = 8) => {
      const histogramRows = await enqueue(async () => {
        const { connection, parquetUrl } = await acquireConnection();
        const result = await connection.query(
          buildHistogramQuery(
            table,
            parquetUrl,
            debouncedSearch,
            columnFilters,
            columnName,
            limit,
          ),
        );

        return result.toArray().map((row) => rowToRecord(row));
      });

      return histogramRows.map((row) => ({
        value: String(row.histogram_value ?? "(null)"),
        count: Number(row.histogram_count ?? 0),
      }));
    },
    [acquireConnection, columnFilters, debouncedSearch, enqueue, table],
  );

  const exportAsCsv = useCallback(
    async (selectedColumns?: string[]) => {
      const exportRows = await enqueue(async () => {
        const { connection, parquetUrl } = await acquireConnection();
        const result = await connection.query(
          buildExportQuery(
            table,
            parquetUrl,
            debouncedSearch,
            columnFilters,
            sorting,
            selectedColumns,
          ),
        );

        return result.toArray().map((row) => rowToRecord(row));
      });

      const availableColumns = new Set(table.columns.map((column) => column.name));
      const exportColumns =
        selectedColumns?.filter((columnName) => availableColumns.has(columnName)) ??
        table.columns.map((column) => column.name);

      return rowsToCsv(exportRows, exportColumns);
    },
    [acquireConnection, columnFilters, debouncedSearch, enqueue, sorting, table],
  );

  return {
    ...state,
    store,
    ensureRange,
    exportAsCsv,
    loadColumnHistogram,
  };
};
