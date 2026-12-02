import type { PathStep, PathTransformLike } from "../coords/pathTypes";

/**
 * Attribute-plan data model — the read side of a key (a BY_DIMENSION whose FIELD part keys a table). A plan is a set
 * of instructions the server hands the client once: sample a zarr array at
 * the probed point (mapped along `path` when the plan is not rooted where the
 * probe lives), then run the chain of HOPS — the landing (a parquet row read
 * with DuckDB, or one object's profile sliced out of a sparse matrix), then
 * every declared reference reachable from it, each bound from the hop
 * before. The server never sends values, credentials, coordinates or SQL:
 * the same plan serves every probed point, so everything here is designed to
 * be cached and executed locally per hover.
 *
 * All types are STRUCTURAL subsets of the generated `AttributePlanFragment`
 * (the `TransformLike` convention): the core never imports the generated API,
 * so it stays framework-free and unit-testable.
 */

export type ParquetStoreLike = {
  id: string;
  bucket: string;
  key: string;
  /**
   * Bytes the store holds, measured when its upload FINISHED. Null while
   * unfinished — and also for stores written before the server recorded it, so
   * null is "unknown", never "empty".
   *
   * Optional here because most readers do not care; the ones that report a
   * failed read do, because it is the difference between "the data is not
   * there yet" and "the read broke".
   */
  sizeBytes?: number | null;
};

export type ZarrStoreLike = {
  id: string;
  bucket: string;
  key: string;
  shape?: readonly number[] | null;
  dtype?: string | null;
  chunks?: readonly number[] | null;
};

/** A path-step transformation (alias of the shared coords type). */
export type AttributePathTransformLike = PathTransformLike;

/** One step from the probed system toward the plan's root (pathToWorld contract). */
export type AttributePathStep = PathStep;

export type AttributeColumnLike = {
  name: string;
  dtype: string;
  longName?: string | null;
  unit?: string | null;
  role?: string | null;
  axisType?: string | null;
  /**
   * Declared foreign key: values of this column identify rows of the target
   * table, which is keyed by its single INDEX coordinate column. A plan's
   * later hops cross the same fact eagerly (when the user switched them on);
   * this is what the HUD's on-demand expand follows for the ones left off.
   */
  references?: {
    id: string;
    name: string;
    store: ParquetStoreLike;
    columns: readonly {
      name: string;
      dtype: string;
      role?: string | null;
      axisType?: string | null;
    }[];
  } | null;
};

/** Fields every sample step carries (the server's `SampleStep` interface). */
export type SampleStepCommonLike = {
  /** The system whose contents are the map; `consumes` is in its axis order. */
  system: {
    id: string;
    name?: string | null;
    axes: readonly { name: string; order: number }[];
  };
  consumes: readonly string[];
  produces: readonly string[];
  passthrough: readonly string[];
};

/** The id lives per PIXEL: index this zarr array at the mapped point.
 * `__typename` optional so legacy fixtures (pre-interface) stay valid. */
export type ArraySampleLike = SampleStepCommonLike & {
  __typename?: "ArraySample";
  store: ZarrStoreLike;
};

/** The id lives per GEOMETRY ROW of a fabriks collection: nothing is sampled
 * at a coordinate — a pick already holds the id and goes straight to the
 * lookup. The store is named for headless workers (and for matching a scene's
 * mesh layers: `collection.store.id`). */
export type MeshSampleLike = SampleStepCommonLike & {
  __typename: "MeshSample";
  store: { id: string; bucket?: string; key?: string };
};

/** The wireframe twin of `MeshSampleLike`: the id lives per GEOMETRY ROW of a
 * konnektion collection, one per traced OBJECT — never per node, whose ids are
 * unique only within their object. */
export type NetworkSampleLike = SampleStepCommonLike & {
  __typename: "NetworkSample";
  store: { id: string; bucket?: string; key?: string };
};

/** The id is a drawn shape's `index` in its collection — never its `id`.
 * Like a mesh pick, nothing is sampled: the hovered shape holds it. */
export type AnnotationSampleLike = SampleStepCommonLike & {
  __typename: "AnnotationSample";
  collection: { id: string };
};

export type SampleLike = ArraySampleLike | MeshSampleLike | NetworkSampleLike | AnnotationSampleLike;

export const isMeshSample = (sample: SampleLike): sample is MeshSampleLike =>
  sample.__typename === "MeshSample";

export const isNetworkSample = (sample: SampleLike): sample is NetworkSampleLike =>
  sample.__typename === "NetworkSample";

export const isAnnotationSample = (sample: SampleLike): sample is AnnotationSampleLike =>
  sample.__typename === "AnnotationSample";

/** Whether only a pick can execute the plan: the id rides on an object, not a pixel. */
export const isPickSample = (
  sample: SampleLike,
): sample is MeshSampleLike | NetworkSampleLike | AnnotationSampleLike =>
  isMeshSample(sample) || isNetworkSample(sample) || isAnnotationSample(sample);

// ---- sparse (matrix) shapes --------------------------------------------------

/** One stored layout of a sparse matrix, as `SparseLayoutRead` publishes it. */
export type SparseLayoutLike = {
  /** Where the layout sits inside the store's prefix (`layouts/axis{k}`). */
  path: string;
  /** Which axis `indptr` walks — the axis one contiguous read selects along. */
  indexedAxis: number;
  /** The uncompressed axes, in the order `indices` was raveled over them. */
  indexOrder: readonly number[];
  nnz?: number;
  dtype?: string;
  chunks?: unknown;
  /** One uncompressed chunk per array: a range read is the whole array. */
  rangeReadable: boolean;
};

export type SparseStoreLike = {
  id: string;
  key: string;
  bucket: string;
  path?: string;
  shape?: readonly number[] | null;
  spec?: string | null;
  layouts: readonly SparseLayoutLike[];
};

/** A `SparseArray`: one layout of a matrix, named by its `path` in `store`. */
export type SparseArrayLike = {
  id: string;
  path: string;
  indexedAxis: number;
  indexedAxisName?: string | null;
  store: SparseStoreLike;
};

export type SparseDatasetLike = {
  id: string;
  name: string;
  axisNames: readonly string[];
  shape: readonly number[];
  /** Which table names the positions along an axis (a gene symbol table). */
  axisReferences: readonly { axis: string; references: { id: string; name: string } }[];
};

// ---- dense array shapes ------------------------------------------------------

/** A dense array an ARRAY hop reads one line of. `dataArrays` are its levels;
 * level 0 is the full-resolution grid. */
export type ArrayDatasetLike = {
  id: string;
  name: string;
  axisNames: readonly string[];
  shape: readonly number[];
  dataArrays: readonly {
    level?: number | null;
    shape?: readonly number[] | null;
    store: { id: string; key: string };
  }[];
};

/**
 * How a value axis of an ARRAY hop relates to an axis of the PROBED system,
 * in grid indices: `sample = probed · scale + offset`. Published only when
 * the graph relates the two (a trace's `t` and the movie's `t` on one clock).
 */
export type ValueAxisMapLike = {
  axis: string;
  probedAxis: string;
  scale: number;
  offset: number;
};

// ---- hops -------------------------------------------------------------------

/**
 * What every hop of a plan's chain carries. `hops[0]` is the landing — the
 * table or matrix the key's id keys, bound from `sample`; every later
 * hop binds from what its `parent` returned, under the name `via` states.
 */
export type AttributeHopBase = {
  /** Position in `hops`; what a child names as its `parent`. */
  index: number;
  /** Null only on the landing, which binds from `sample`. */
  parent?: number | null;
  /**
   * `ONE`: bind each key as a scalar. `MANY`: bind a list (every position a
   * SPARSE parent returned) and expect the keys back per row. A floor: a ONE
   * lookup may still return several rows.
   */
  cardinality: string;
  /**
   * The declared reference this hop crosses; null on the landing. Whichever
   * of `column`/`axis` is set, its name is what the hop's lookup binds under.
   */
  via?: {
    column?: {
      name: string;
      longName?: string | null;
      role?: string | null;
      axisType?: string | null;
    } | null;
    axis?: string | null;
    /**
     * Which way the fact is crossed. FORWARD (or absent, as attribute plans
     * were before it existed): as declared. REVERSE: a `references` read
     * backwards — the parent row's INDEX bound into this table's referencing
     * column (a cluster's members). SAME_ROWS: the same row in another table,
     * the parent's INDEX mapped through `lookup.keyMap`. Only a row's plan
     * (`rowPlan`) carries the last two.
     */
    direction?: string | null;
  } | null;
  /** The picker's name for this hop (`colorBys[].joinPath`); empty on the
   * landing and once the chain has crossed a matrix. */
  joinPath?: readonly { table: { id: string; name: string }; column: { name: string } }[];
};

/** A hop landing in a table: rows of a parquet, read with DuckDB. */
export type TableHopLike = AttributeHopBase & {
  table: {
    id: string;
    name: string;
    /** (Row plans) The table's columns by role: which one is its INDEX. */
    columns?: readonly { name: string; role?: string | null; axisType?: string | null }[] | null;
    /** (Row plans) Which container's objects the rows are, and as what structure. */
    keyedBy?: readonly TableKeyLike[] | null;
  };
  sparseDataset?: null;
  arrayDataset?: null;
  lookup: {
    kind: "TABLE";
    store: ParquetStoreLike;
    /** Bind order after the parquet path. `axis` names the held value. */
    keyColumns: readonly { axis: string; column: AttributeColumnLike }[];
    /** What the statement selects — every declared non-coordinate column. */
    attributes: readonly AttributeColumnLike[];
    /** (A SAME_ROWS hop) The held id as the target's INDEX: `id · scale +
     * offset`; null when the id is the same in both tables. */
    keyMap?: { scale: number; offset: number } | null;
  };
};

/**
 * One container keying a table (`TableDataset.keyedBy`): its objects ARE the
 * table's rows. `structure` is what each row opens as (`@mikro/meshobject`),
 * null where a row has none yet (a label of a mask).
 */
export type TableKeyLike = {
  produces: readonly string[];
  structure?: string | null;
  source: { __typename?: string; id?: string; label?: string | null };
};

/** A hop landing in a matrix: one object's whole profile, a slice of the
 * object-major layout. No SQL and no database in the path. */
export type SparseHopLike = AttributeHopBase & {
  table?: null;
  sparseDataset: SparseDatasetLike;
  arrayDataset?: null;
  lookup: {
    kind: "SPARSE";
    sparseArray: SparseArrayLike;
    /** The axis the held id binds — the one `sparseArray`'s `indptr` indexes. */
    keyAxis: string;
    /** The name the worker holds that id under (`keyAxis` on a landing). */
    keyHeld?: string | null;
    /** What comes back is indexed by; unravelled through `indexOrder` above rank two. */
    valueAxes: readonly string[];
    attributes?: readonly AttributeColumnLike[];
  };
};

/**
 * A hop landing in a dense array: one object's line through it — a cell's
 * trace out of a `(cell, t)` array derived from the table of cells. The held
 * id selects ONE position along `keyAxis`; what comes back runs along the
 * value axis.
 */
export type ArrayHopLike = AttributeHopBase & {
  table?: null;
  sparseDataset?: null;
  arrayDataset: ArrayDatasetLike;
  lookup: {
    kind: "ARRAY";
    /** The array axis the held id binds. */
    keyAxis: string;
    /** The name the worker holds that id under (`keyAxis` on a landing). */
    keyHeld?: string | null;
    /** Held id → position along `keyAxis`: `id · scale + offset`. The
     * derivation edge already inverted by the server; absent = the id is the
     * position. */
    keyMap?: { scale: number; offset: number } | null;
    /** What comes back is indexed by. One axis: a line. */
    valueAxes: readonly string[];
    valueAxisMaps?: readonly ValueAxisMapLike[] | null;
    attributes?: readonly AttributeColumnLike[];
  };
};

export type AttributeHopLike = TableHopLike | SparseHopLike | ArrayHopLike;

export const isTableHop = (hop: AttributeHopLike): hop is TableHopLike =>
  hop.lookup.kind === "TABLE";

export const isSparseHop = (hop: AttributeHopLike): hop is SparseHopLike =>
  hop.lookup.kind === "SPARSE";

export const isArrayHop = (hop: AttributeHopLike): hop is ArrayHopLike =>
  hop.lookup.kind === "ARRAY";

export type AttributePlanLike = {
  /** The key the plan was built from — half of the staleness key. */
  edge: { id: string; version: number };
  path: readonly AttributePathStep[];
  sample: SampleLike;
  /** The chain, in execution order; a hop's parent always precedes it. Never
   * empty — the plan cache refuses a plan without a landing. */
  hops: readonly AttributeHopLike[];
};

/**
 * What a picked ROW of a table reaches (`rowPlan`): a point of a chart of
 * values. No sample and no path — the row's INDEX value IS the id, held under
 * `key.axis` — then `hops`, run exactly as an attribute plan's.
 */
export type RowPlanLike = {
  kind: "row";
  table: { id: string; name: string };
  key: { axis: string; column: AttributeColumnLike };
  hops: readonly AttributeHopLike[];
};

/** Either kind of plan the executor runs. */
export type PlanLike = AttributePlanLike | RowPlanLike;

export const isRowPlan = (plan: PlanLike): plan is RowPlanLike =>
  (plan as RowPlanLike).kind === "row";

/** The landing: the table or matrix the sampled id (or the picked row) keys directly. */
export const landingOf = (plan: PlanLike): AttributeHopLike => plan.hops[0];

export type HopSourceKind = "TABLE" | "SPARSE" | "ARRAY";

/** What a hop lands in, uniformly: the table's, the matrix's or the array's identity. */
export const hopSource = (
  hop: AttributeHopLike,
): { id: string; name: string; kind: HopSourceKind } =>
  isSparseHop(hop)
    ? { id: hop.sparseDataset.id, name: hop.sparseDataset.name, kind: "SPARSE" }
    : isArrayHop(hop)
      ? { id: hop.arrayDataset.id, name: hop.arrayDataset.name, kind: "ARRAY" }
      : { id: hop.table.id, name: hop.table.name, kind: "TABLE" };

/**
 * The plan's full identity: the landing plus the key plus every path
 * step, each as `(id, version)`. This is the ONLY staleness vector a plan has
 * — parquet contents changing never stales one — so it doubles as the cache
 * key for prepared statements and result LRUs.
 */
export const planIdentity = (plan: PlanLike): string =>
  isRowPlan(plan)
    ? // A row plan is the table's: the same for every row, and stale only when
      // the table is (which the cache's table key already says).
      `row:${plan.table.id}`
    : [
    `${hopSource(landingOf(plan)).id}:${plan.edge.id}@${plan.edge.version}`,
    ...plan.path.map(
      (step) =>
        `${step.inverted ? "~" : ""}${step.transformation?.id ?? "?"}@${step.transformation?.version ?? "?"}`,
    ),
  ].join("|");

/**
 * One hop's identity: the plan's, and for a later hop its position and what
 * it lands in. The landing's key IS the plan identity, so everything keyed
 * per plan before the chain existed (persisted selections included) keeps
 * its key.
 */
export const hopKey = (plan: PlanLike, hop: AttributeHopLike): string =>
  hop.index === 0
    ? planIdentity(plan)
    : `${planIdentity(plan)}#${hop.index}:${hopSource(hop).id}`;

/** The name the hop binds its parent's values under (`via`), or null on the landing. */
export const hopViaName = (hop: AttributeHopLike): string | null =>
  hop.via?.column?.name ?? hop.via?.axis ?? null;

export type HopDirectionValue = "FORWARD" | "REVERSE" | "SAME_ROWS";

/** The hop's direction; an attribute plan's hops predate it and are FORWARD. Null for one this client does not know. */
export const hopDirection = (hop: AttributeHopLike): HopDirectionValue | null => {
  const direction = hop.via?.direction ?? "FORWARD";
  return direction === "FORWARD" || direction === "REVERSE" || direction === "SAME_ROWS" ? direction : null;
};

/** A row's id, as a hop's rows carry it. */
export type RowId = number | bigint | string;

/** A table's INDEX column — what its rows are found by (the lookup engine's rule). */
export const indexColumnOf = (hop: AttributeHopLike): string | null => {
  if (!isTableHop(hop)) return null;
  const column = hop.table.columns?.find((c) => c.role === "COORDINATE" && c.axisType === "INDEX");
  return column?.name ?? null;
};

/** A structure a row opens as. */
export type RowObject = { identifier: string; id: string; source: { id: string; label: string | null } };

/**
 * What a hop's rows ARE: one structure per row id and per container keying
 * the table that names a structure. A mesh collection's object is
 * `<collection>:<id>`, the rule `MeshObject.id` and its route already use.
 */
export const objectsOf = (hop: AttributeHopLike, ids: readonly RowId[]): RowObject[] => {
  if (!isTableHop(hop)) return [];
  const out: RowObject[] = [];
  for (const key of hop.table.keyedBy ?? []) {
    if (!key.structure || !key.source.id) continue;
    for (const id of ids) {
      out.push({
        identifier: key.structure,
        id: `${key.source.id}:${String(id)}`,
        source: { id: key.source.id, label: key.source.label ?? null },
      });
    }
  }
  return out;
};

/**
 * Display metadata for one hop, captured when a fetch begins so the HUD can
 * render a block (and offer the `references` follow-up) without holding the
 * plan itself. Also what the settings picker lists.
 */
export type HopMeta = {
  hopKey: string;
  planKey: string;
  index: number;
  parentKey: string | null;
  kind: HopSourceKind;
  /** The table's or the matrix's name. */
  name: string;
  sourceId: string;
  attributes: readonly AttributeColumnLike[];
  /** How this hop is reached from its parent, for a label: `via <column>`,
   * `along <axis>`, `members via <column>` or `same rows`; null on the landing. */
  via: string | null;
  /** FORWARD, REVERSE or SAME_ROWS (row plans); null for one unknown. */
  direction: HopDirectionValue | null;
  cardinality: "ONE" | "MANY";
  /** (SPARSE, ARRAY) The value axes a profile or a line is indexed by. */
  valueAxes: readonly string[];
};

const viaLabel = (hop: AttributeHopLike): string | null => {
  const column = hop.via?.column ? (hop.via.column.longName ?? hop.via.column.name) : null;
  const direction = hopDirection(hop);
  if (direction === "REVERSE") return column ? `members via ${column}` : "members";
  if (direction === "SAME_ROWS") return "same rows";
  return column ? `via ${column}` : hop.via?.axis ? `along ${hop.via.axis}` : null;
};

export const hopMetaOf = (plan: PlanLike, hop: AttributeHopLike): HopMeta => {
  const source = hopSource(hop);
  const parent =
    hop.parent === null || hop.parent === undefined
      ? null
      : plan.hops.find((candidate) => candidate.index === hop.parent) ?? null;
  return {
    hopKey: hopKey(plan, hop),
    planKey: planIdentity(plan),
    index: hop.index,
    parentKey: parent ? hopKey(plan, parent) : null,
    kind: source.kind,
    name: source.name,
    sourceId: source.id,
    attributes: hop.lookup.attributes ?? [],
    via: hop.parent === null || hop.parent === undefined ? null : viaLabel(hop),
    direction: hopDirection(hop),
    cardinality: hop.cardinality === "MANY" ? "MANY" : "ONE",
    valueAxes: isSparseHop(hop) || isArrayHop(hop) ? hop.lookup.valueAxes : [],
  };
};

/** Metadata for the given hops (default: every hop) of a plan, in order. */
export const hopMetasOf = (
  plan: PlanLike,
  hops: readonly AttributeHopLike[] = plan.hops,
): HopMeta[] => hops.map((hop) => hopMetaOf(plan, hop));

/**
 * Identity of the probed point the attributes belong to. Deliberately
 * scene-agnostic: `pointId` is an OPAQUE identity for the queried point —
 * equal ids mean the same request (latest-wins dedupe), nothing more. Hosts
 * extend this with whatever they need to rebuild coordinates (the scene adds
 * `layerId`/`voxelIndex`/`sliceSignature`); the resolver and store merge
 * logic are generic over that extension.
 */
export type AttributeFetchKey = {
  /** The probed system the plans were discovered for. */
  systemId: string;
  /** Opaque point identity within that system. */
  pointId: string;
};

export const attributeKeyId = (key: AttributeFetchKey): string =>
  `${key.systemId}|${key.pointId}`;

export const isSameAttributeKey = (
  a: AttributeFetchKey,
  b: AttributeFetchKey,
): boolean => attributeKeyId(a) === attributeKeyId(b);

export type AttributeRow = Record<string, unknown>;

export type PlanRowsStatus =
  /** Sampling or lookup still running. */
  | "pending"
  /** Lookup ran; `rows` holds 0..n results (plural is the contract). */
  | "rows"
  /** Sampled value was 0 — background, nothing to look up. */
  | "background"
  /** The path (or held/bind construction) could not be composed. */
  | "unreachable"
  | "error";

/** One object's line through a dense array: what an ARRAY hop settles to. */
export type PlanSeries = {
  /** The samples, in order along `axis`. Shared with the reader's cache —
   * read-only, and compared by identity. */
  values: Float32Array;
  /** The value axis the samples run along. */
  axis: string;
  /** The position along the key axis that was read. */
  index: number;
  /** Every `stride`-th sample of the stored line was read (1 = all of it). */
  stride: number;
  /** Where the probed point sits along the line, as an index into `values`;
   * null when the graph does not relate the two axes. */
  marker: number | null;
};

/** One of several lines an ARRAY hop read: a member's, named by the id it was bound with. */
export type PlanLine = PlanSeries & { id: number | bigint };

export type PlanRowsState = {
  status: PlanRowsStatus;
  /** For a TABLE hop, the parquet rows. For a SPARSE hop, one row per
   * nonzero of the profile: `position`, `value`, and one key per value axis
   * (`[axis]: coordinate`) — sorted by value, descending, capped. */
  rows: readonly AttributeRow[];
  /** The sampled object id (what the mask said), for display. */
  sampledValue?: number | bigint | null;
  /** Where the sampled value came from — mirrors probe provenance. */
  sampleSource?: "resident" | "exact";
  error?: string;
  /** Set when `rows` is a cap over a longer answer (a sparse profile). */
  truncated?: { shown: number; total: number };
  /** (ARRAY) The line read; `rows` stays empty. */
  series?: PlanSeries;
  /**
   * (ARRAY) One line per id, when the parent returned several (a cluster's
   * members): in the parent's row order, absent ones dropped. `series` is
   * then unset; `rows` stays empty.
   */
  lines?: readonly PlanLine[];
  /**
   * (Row plans) The INDEX ids the rows are, in row order: what `objectsOf`
   * turns into structures and a REVERSE or SAME_ROWS child binds. From the
   * rows where they carry the INDEX, else from what the hop was bound with.
   */
  ids?: readonly RowId[];
};

/** Everything known about the attributes under one probed point. */
export type ProbedAttributes<K extends AttributeFetchKey = AttributeFetchKey> = {
  key: K;
  /** Hop key (`hopKey`) → its current state. Keyed per HOP, so a plan whose
   * chain crosses a reference renders one block per table it reached. */
  byPlan: Record<string, PlanRowsState>;
  /** Hop key → display metadata, captured when the fetch began. */
  planMeta: Record<string, HopMeta>;
};

/**
 * The whole probed-attributes slice for one point, in ONE object.
 *
 * The synchronous "everything was already cached" path used to reach the store
 * through `begin` + one `merge` per plan — 1+N separate commits, each waking
 * every React subscriber, on a path that runs whenever the cursor re-crosses a
 * voxel it has already visited.
 *
 * Returns null when the result is value-equal to `current`, so the caller can
 * skip the set entirely: re-crossing the same voxel with the same cached rows
 * then costs zero renders rather than 1+N.
 */
export function buildProbedAttributes<K extends AttributeFetchKey>(
  current: ProbedAttributes<K> | null,
  key: K,
  planMeta: ProbedAttributes<K>["planMeta"],
  states: readonly (readonly [string, PlanRowsState])[],
): ProbedAttributes<K> | null {
  const byPlan: Record<string, PlanRowsState> = {};
  for (const [planKey, state] of states) byPlan[planKey] = state;

  if (
    current !== null &&
    isSameAttributeKey(current.key, key) &&
    samePlanRows(current.byPlan, byPlan)
  ) {
    return null;
  }
  return { key, byPlan, planMeta };
}

const sameLines = (a: readonly PlanLine[] | undefined, b: readonly PlanLine[] | undefined): boolean => {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((line, i) => line.values === b[i].values && line.marker === b[i].marker && line.id === b[i].id);
};

const samePlanRows = (
  a: Record<string, PlanRowsState>,
  b: Record<string, PlanRowsState>,
): boolean => {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const planKey of keys) {
    const left = a[planKey];
    const right = b[planKey];
    if (left === right) continue;
    if (left === undefined || right === undefined) return false;
    // `rows` is compared by IDENTITY on purpose: it comes from the engine's
    // result LRU, so the same lookup hands back the same array — a deep
    // compare would buy nothing and cost per cell.
    if (
      left.status !== right.status ||
      left.rows !== right.rows ||
      left.series?.values !== right.series?.values ||
      left.series?.marker !== right.series?.marker ||
      !sameLines(left.lines, right.lines) ||
      left.sampledValue !== right.sampledValue ||
      left.sampleSource !== right.sampleSource ||
      left.error !== right.error ||
      left.truncated?.total !== right.truncated?.total
    ) {
      return false;
    }
  }
  return true;
};

/**
 * Merge one plan's settled state into the probed-attributes slice. Returns
 * null when `key` no longer matches the active entry — callers must treat
 * that as a no-op set (same state object) so late async arrivals never cause
 * renders. Mirrors `applyExactValues`.
 */
export function applyAttributeRows<K extends AttributeFetchKey>(
  current: ProbedAttributes<K> | null,
  key: K,
  planKey: string,
  state: PlanRowsState,
): ProbedAttributes<K> | null {
  if (current === null || !isSameAttributeKey(current.key, key)) return null;
  if (!(planKey in current.byPlan)) return null;
  return {
    ...current,
    byPlan: { ...current.byPlan, [planKey]: state },
  };
}
