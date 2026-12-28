import { LruMap } from "@/core/util/lruMap";
import type { useMikro } from "@/mikro/api/funcs";
import { GetLabelBoxTablesDocument, type GetLabelBoxTablesQuery } from "@/mikro/api/graphql";
import { acquireAttributeService } from "@/mikro/lib/attributes/attributeService";
import { createWindowReader } from "@/mikro/lib/zarr/windowReader";
import { statedLevelScaleFactors } from "../scene/platform/coords/levelGeometry";
import { buildSliceMap, resolveFixedDimIndex } from "../scene/platform/coords/selection";
import type { LayerState } from "../scene/platform/model/layerModel";
import { boxColumns, labelBoxSql, rowToBox, type LabelBox } from "./labelBox";
import { MAX_OBJECTS, pickScanLevel, scanLabels, type LabelObject, type LabelScan } from "./labelScan";

/**
 * The objects of a mask with their boxes: from the BOXED table it keys where there is one, else
 * read off the mask (`labelScan.ts`). One answer per mask, shared by the layer card, the probe
 * menu and the label link.
 */

export type LabelDeps = { client: ReturnType<typeof useMikro>; datalayer: string };
type Table = GetLabelBoxTablesQuery["tableDatasets"][number];

/** Below everything the picture itself is waiting for. */
const SCAN_PRIORITY = 0;

/** The index read along each axis the mask is not drawn along (time); null on those it is. */
export const labelPins = (layer: LayerState, selections: Readonly<Record<string, number>>): (number | null)[] => {
  const slices = buildSliceMap(layer.lens.slices);
  return layer.lens.dataset.axisNames.map((axis, d) =>
    axis === layer.xAxis || axis === layer.yAxis || axis === layer.zAxis
      ? null
      : resolveFixedDimIndex(slices[axis], selections[axis], layer.lens.dataset.shape[d]),
  );
};

export const labelBackground = (layer: LayerState) => layer.labelRender?.background ?? 0;

const boxTable = async ({ client }: LabelDeps, mask: string): Promise<Table | null> => {
  const { data } = await client.query<GetLabelBoxTablesQuery>({
    query: GetLabelBoxTablesDocument,
    variables: { mask },
  });
  return (
    data.tableDatasets.find((table) => {
      const { key, axes } = boxColumns(table.columns);
      return key && axes.length > 0;
    }) ?? null
  );
};

const readTable = async (
  deps: LabelDeps,
  table: Table,
  ask: { label: number } | { limit: number },
): Promise<LabelObject[]> => {
  const { service, release } = acquireAttributeService(deps);
  try {
    const rows = await service.engine.readAcross([{ id: table.store.id }], (urlOf) => {
      const sql = labelBoxSql(table.columns, urlOf(table.store.id), ask);
      if (!sql) throw new Error(`'${table.name}' declares no row key or no box`);
      return sql;
    });
    return rows.map((row) => ({ id: Number(row.label), box: rowToBox(row) }));
  } finally {
    release();
  }
};

const scanMask = async (deps: LabelDeps, layer: LayerState, pins: readonly (number | null)[]): Promise<LabelScan> => {
  const { axisNames, shape, dataArrays } = layer.lens.dataset;
  const spatial = axisNames.flatMap((_, d) => (pins[d] === null ? [d] : []));
  const level = pickScanLevel(dataArrays, spatial);
  if (!level) throw new Error('This mask is too large to list its objects. Run "Box labels" on it first.');
  const reader = createWindowReader(() => deps);
  return scanLabels({
    level,
    axisNames,
    baseShape: shape,
    factors: statedLevelScaleFactors(dataArrays, axisNames.length)[dataArrays.indexOf(level)],
    spatial,
    pins,
    background: labelBackground(layer),
    // Exact: a float32 rounds an id past 2^24.
    read: (store, ranges) => reader.read(store, ranges, { fidelity: "exact", priority: SCAN_PRIORITY }),
  });
};

/** Per client, so two deployments' masks of one id never meet. */
const answers = new WeakMap<object, LruMap<Promise<LabelScan>>>();

const once = (client: object, key: string, load: () => Promise<LabelScan>): Promise<LabelScan> => {
  let held = answers.get(client);
  if (!held) answers.set(client, (held = new LruMap(8)));
  const known = held.get(key);
  if (known) return known;
  const answer = load();
  held.set(key, answer);
  answer.catch(() => held.take(key)); // the next ask tries again
  return answer;
};

export const loadLabelObjects = async (
  deps: LabelDeps,
  layer: LayerState,
  pins: readonly (number | null)[],
): Promise<LabelScan> => {
  const mask = layer.lens.dataset.id;
  const background = labelBackground(layer);
  try {
    const table = await boxTable(deps, mask);
    if (table) {
      return await once(deps.client, `table:${table.store.id}:${background}`, async () => {
        const objects = await readTable(deps, table, { limit: MAX_OBJECTS + 1 });
        return {
          objects: objects.slice(0, MAX_OBJECTS).filter(({ id }) => id !== background),
          truncated: objects.length > MAX_OBJECTS,
          scale: 1,
        };
      });
    }
  } catch (error) {
    console.warn(`[labels] the box table of mask ${mask} can't be read, reading the mask instead:`, error);
  }
  return once(deps.client, `mask:${mask}:${background}:${pins.join(",")}`, () => scanMask(deps, layer, pins));
};

/** One object's box, also one past the end of the list. Null when the mask has none of that id. */
export const findLabelBox = async (
  deps: LabelDeps,
  layer: LayerState,
  pins: readonly (number | null)[],
  label: number,
): Promise<LabelBox | null> => {
  const { objects, truncated } = await loadLabelObjects(deps, layer, pins);
  const known = objects.find(({ id }) => id === label);
  if (known) return known.box;
  if (!truncated) return null;
  const table = await boxTable(deps, layer.lens.dataset.id);
  return table ? ((await readTable(deps, table, { label }))[0]?.box ?? null) : null;
};
