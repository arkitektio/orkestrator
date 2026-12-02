import { Switch } from "@/core/ui/switch";
import { useMikro } from "@/mikro/api/funcs";
import {
  GetCoordinateGraphDocument,
  GetCoordinateGraphQuery,
  GetCoordinateGraphQueryVariables,
  PlacementValidity,
} from "@/mikro/api/graphql";
import {
  Background,
  Controls,
  MarkerType,
  Panel,
  PanelPosition,
  ReactFlow,
  ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import React from "react";
import { combineControls } from "../explore/explore";
import { FoldAllButton } from "../explore/FoldAllButton";
import { useExploration } from "../explore/useExploration";
import { useTween } from "../explore/useTween";
import {
  coordinateWalkState,
  CoordinateState,
  initialCoordinates,
  mergeCoordinates,
  toCoordinateGraph,
} from "./coordinateExplore";
import CoordinateSystemNode, {
  OCCUPANCY_LABEL,
  OCCUPANCY_SWATCH,
  Occupancy,
} from "./CoordinateSystemNode";
import { facingHandles, sourceHandleId, targetHandleId } from "./handles";
import { forceLayout, RESIDENCY_SPRING, TRANSFORMATION_SPRING } from "./forceLayout";
import { NODE_DIAMETER } from "./nodeSize";
import ResidentNode, { RESIDENT_SWATCH } from "./ResidentNode";
import { partitionSystems, transformationKey } from "./simplify";
import { describeTransformation, GraphEdge, GraphNode } from "./types";

export type CoordinateGraph = GetCoordinateGraphQuery["coordinateGraph"];

const nodeTypes = {
  coordinateSystem: CoordinateSystemNode,
  resident: ResidentNode,
};

// `currentColor`, not `hsl(var(--muted-foreground))`: this app's design tokens
// are Tailwind v4 oklch() values, so wrapping one in hsl() yields an invalid
// color — the stroke is ignored and the arrow marker (an SVG <marker> with an
// invalid fill) renders nothing at all.
const marker = {
  type: MarkerType.ArrowClosed,
  width: 16,
  height: 16,
  color: "currentColor",
};

const transformationStyle = { stroke: "currentColor", strokeWidth: 1.5 };

// An identity is the one edge that says the two spaces ARE the same space under
// two names — nothing moves across it, and a chain that crosses it has not
// really gone anywhere. That deserves to be readable from across the graph
// rather than by reading a label, so it is the only coloured, heavy line in a
// picture of thin grey ones. `--chart-4` directly: the design tokens are
// complete `oklch()` values, so they can be handed to `stroke` as they are (the
// same reason `hsl(var(--…))` is wrong here).
const IDENTITY_COLOR = "var(--chart-4)";

const identityStyle = { stroke: IDENTITY_COLOR, strokeWidth: 3 };

// The arrowhead cannot inherit the line: React Flow hoists each distinct marker
// spec into one shared `<defs>` entry, so `currentColor` inside it resolves
// against the SVG wrapper's colour, not against the edge that references it. An
// identity edge therefore carries its own marker, with the colour spelled out.
const identityMarker = { ...marker, color: IDENTITY_COLOR };

// An assumed map must be visible without reading the label — the schema is
// emphatic about it — and an unmappable one is not a step the geometry can
// travel through at all. Composed onto whatever the edge already is rather than
// replacing it: validity is about whether the map HOLDS, identity is about what
// the map IS, and an assumed identity is both at once.
const DOUBTED = { strokeDasharray: "5 4" };

// Residency is not a map. It is drawn as the faintest possible tie so the eye
// reads the transformation chain first and "who lives here" second.
const residencyStyle = {
  stroke: "currentColor",
  strokeWidth: 1,
  strokeDasharray: "2 3",
  opacity: 0.5,
};

/** Every residency edge's id starts so: what tells it from a transformation in the layout. */
const RESIDENCY_PREFIX = "lives-in-";

const residentNodeId = (systemId: string, resident: { __typename: string; id: string }) =>
  `r-${systemId}-${resident.__typename}-${resident.id}`;

const PYRAMID_LEVEL = "DataArray";

/** A space whose only residents are pyramid levels — never the root. */
const isPyramidOnly =
  (rootId: string) => (system: CoordinateGraph["systems"][number]) =>
    system.id !== rootId &&
    system.residents.length > 0 &&
    system.residents.every((resident) => resident.__typename === PYRAMID_LEVEL);

/**
 * Coordinate systems and their residents are the nodes; the transformations
 * between systems are the edges, labelled with what the map actually does and
 * drawn in their true stored direction (input → output). It draws what the
 * exploration unfolded (`coordinateExplore.ts`), which only ever holds edges
 * between two drawn spaces; one with an endpoint missing anyway is dropped
 * rather than drawn dangling, and counted.
 *
 * `simplify` hides pyramids, folds interchangeable systems into one node
 * (simplify.ts) that lists its residents inside the orb, and folds the equal
 * transformations between them into one edge with a count. Unsimplified, every
 * class is one system, so both views are the same walk.
 */
const buildGraph = (
  graph: CoordinateGraph,
  simplify: boolean,
): { nodes: GraphNode[]; edges: GraphEdge[]; dropped: number } => {
  const known = new Set(graph.systems.map((system) => system.id));
  let dropped = 0;

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  // Simplified, pyramids are gone entirely: no level as a resident, and no
  // system that exists only to hold levels (nor the scales into it).
  const hidden = new Set(
    simplify
      ? graph.systems.filter(isPyramidOnly(graph.root.id)).map((s) => s.id)
      : [],
  );
  const systems = graph.systems
    .filter((system) => !hidden.has(system.id))
    .map((system) =>
      simplify
        ? {
            ...system,
            residents: system.residents.filter(
              (resident) => resident.__typename !== PYRAMID_LEVEL,
            ),
          }
        : system,
    );
  const transformations = graph.transformations.filter(
    (t) => !hidden.has(t.input?.id ?? "") && !hidden.has(t.output?.id ?? ""),
  );

  const classOf = simplify
    ? partitionSystems({ root: graph.root, systems, transformations })
    : new Map(systems.map((system, index) => [system.id, index]));

  const classes = new Map<number, CoordinateGraph["systems"]>();
  for (const system of systems) {
    const members = classes.get(classOf.get(system.id)!) ?? [];
    members.push(system);
    classes.set(classOf.get(system.id)!, members);
  }

  // The node a system is drawn as: its class's representative. The root is a
  // class of its own, so it always represents itself.
  const drawnAs = new Map<string, string>();

  for (const members of classes.values()) {
    const [system] = members;
    for (const member of members) drawnAs.set(member.id, system.id);

    nodes.push({
      id: system.id,
      type: "coordinateSystem" as const,
      position: { x: 0, y: 0 },
      data: {
        system,
        isRoot: system.id === graph.root.id,
        group: members.length > 1 ? members : undefined,
        inlineResidents: simplify,
      },
    });

    // Simplified, the orb carries its residents itself.
    if (simplify) continue;

    // Who lives in this space, as its own node hanging off it. A resident can
    // only live in one system, so the id is per (system, resident) and never
    // collides.
    for (const resident of system.residents) {
      const id = residentNodeId(system.id, resident);
      nodes.push({
        id,
        type: "resident" as const,
        position: { x: 0, y: 0 },
        data: { resident, systemId: system.id },
      });
      edges.push({
        id: `${RESIDENCY_PREFIX}${id}`,
        source: system.id,
        target: id,
        // Straight: residency is a tie, not a route.
        type: "straight" as const,
        style: residencyStyle,
      });
    }
  }

  const folded = new Map<
    string,
    { transformation: CoordinateGraph["transformations"][number]; count: number }
  >();

  for (const transformation of transformations) {
    const input = transformation.input;
    const output = transformation.output;
    // Not silent: a transformation with an endpoint missing from the walk
    // cannot be drawn, and a graph that quietly renders fewer edges than the
    // server returned is worse than one that says so.
    if (!input || !output || !known.has(input.id) || !known.has(output.id)) {
      dropped++;
      continue;
    }

    const key = simplify
      ? `${drawnAs.get(input.id)} ${drawnAs.get(output.id)} ${transformationKey(transformation)}`
      : transformation.id;
    const seen = folded.get(key);
    if (seen) seen.count++;
    else folded.set(key, { transformation, count: 1 });
  }

  for (const { transformation, count } of folded.values()) {
    const unmappable = transformation.__typename === "UnmappableTransformation";
    const assumed = transformation.validity === PlacementValidity.Unknown;
    const identity = transformation.__typename === "IdentityTransformation";
    const base = identity ? identityStyle : transformationStyle;
    const label = identity ? "≡ identity" : describeTransformation(transformation);

    edges.push({
      id: transformation.id,
      source: drawnAs.get(transformation.input!.id)!,
      target: drawnAs.get(transformation.output!.id)!,
      // Bezier, not smoothstep: right angles read as a routed pipeline, and
      // nothing about where these spaces landed is orthogonal any more.
      type: "default" as const,
      // React Flow draws the label on the line itself, which is all a
      // transformation needs to say from across the graph. The rest — axes,
      // validity, a composite's children — is the edge table's job.
      // The one label that is not just what the map does: `≡` says "the same
      // space" in one glyph, and an identity has no numbers to show anyway.
      label: count > 1 ? `${label} ×${count}` : label,
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 4,
      // Fully opaque, like the nodes: a chip you can see the line through is a
      // chip with a stroke drawn across its text.
      labelBgStyle: { fill: "var(--background)", fillOpacity: 1 },
      // `fill` explicitly, paired with the chip's `--background`. React Flow's
      // default for the label is `fill: inherit`, and nothing up the SVG chain
      // sets one — so it lands on SVG's initial black, which is invisible on a
      // dark chip. `currentColor` would not fix it either: that resolves to the
      // wrapper's muted-foreground, which is chosen to contrast with the PAGE,
      // and this text sits on the chip.
      labelStyle: identity
        ? { fontSize: 10, fill: IDENTITY_COLOR, fontWeight: 700 }
        : { fontSize: 10, fill: "var(--foreground)" },
      style: unmappable || assumed ? { ...base, ...DOUBTED } : base,
      markerEnd: unmappable ? undefined : identity ? identityMarker : marker,
    });
  }

  return { nodes, edges, dropped };
};

/**
 * The simplify switch, at the bottom of the canvas. Says what folding bought
 * while it is on, so "nothing changed" reads as "nothing was alike".
 */
const SimplifyToggle = ({
  simplified,
  onChange,
  systems,
  drawn,
}: {
  simplified: boolean;
  onChange: (simplified: boolean) => void;
  systems: number;
  drawn: number;
}) => (
  <label className="flex items-center gap-2 rounded-md border bg-background/80 px-2 py-1 text-[10px] text-foreground backdrop-blur">
    <Switch size="sm" checked={simplified} onCheckedChange={onChange} />
    Simplify
    {simplified && (
      <span className="font-mono text-muted-foreground">
        {systems === drawn
          ? "nothing alike"
          : `${systems} → ${drawn} systems`}
      </span>
    )}
  </label>
);

const Legend = ({
  systems,
  residents,
  transformations,
  folded,
  dropped,
}: {
  systems: number;
  residents: number;
  transformations: number;
  folded: number;
  dropped: number;
}) => (
  <div className="flex max-w-[440px] flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-background/80 px-2 py-1 text-[10px] text-foreground backdrop-blur">
    {/* Each swatch is its node in miniature — the ring for a space, the small
        solid disc for a resident — so the key teaches the same shape language
        the canvas uses rather than a parallel one made of dots. */}
    {(Object.keys(OCCUPANCY_SWATCH) as Occupancy[]).map((occupancy) => (
      <span key={occupancy} className="flex items-center gap-1">
        <span className={OCCUPANCY_SWATCH[occupancy]} />
        {OCCUPANCY_LABEL[occupancy]}
      </span>
    ))}
    <span className="flex items-center gap-1">
      <span className={RESIDENT_SWATCH} />
      resident
    </span>
    <span className="flex items-center gap-1">
      <span
        className="h-0 w-4 border-t-[3px]"
        style={{ borderColor: IDENTITY_COLOR }}
      />
      identity — the same space
    </span>
    <span className="flex items-center gap-1">
      <span className="h-0 w-4 border-t-2 border-dashed border-muted-foreground/60" />
      assumed or unmappable
    </span>
    <span className="w-full border-t pt-1 font-mono text-muted-foreground">
      {systems} systems · {residents} residents · {transformations}{" "}
      transformations
      {folded > 0 && <> · {folded} folded away</>}
      {dropped > 0 && (
        <span className="text-warning">
          {" "}
          · {dropped} not drawn (no input or output)
        </span>
      )}
    </span>
    <span className="w-full text-muted-foreground">
      Click a space to unfold what it is linked to; click it again to fold.
    </span>
  </div>
);

type Positioned = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Where new nodes grow out of: the space that was unfolded. */
  origin: { x: number; y: number } | null;
};

/**
 * The coordinate graph around one space, explored like the lineage graph is
 * (`explore/`): it opens on the neighbourhood the page walked, and clicking a
 * space unfolds it, asking the server for every space one transformation away
 * and merging them in; clicking it again folds back what it brought in. The
 * new spaces grow out of the clicked one and push the others aside; nothing
 * else moves, and the clicked space stays where it is (`forceLayout`,
 * `useTween`).
 *
 * Unfolding is both ways at once and by click only: a stress layout has no
 * left or right to put a "parents" and a "children" button on.
 */
export const CoordinateGraphFlow = ({
  graph,
  maxDepth,
  legendPosition = "top-left",
}: {
  /** The page's first walk. A new root is a new graph: key this component by it. */
  graph: CoordinateGraph;
  /** How far that walk went (`null`: all of it), so the canvas knows which spaces it already walked. */
  maxDepth?: number | null;
  /**
   * Where the legend parks. A page that puts its own title over the canvas owns
   * that corner, and the flow cannot know — so the caller says. Default is the
   * corner it has always used, for the sidebar tabs that overlay nothing.
   */
  legendPosition?: PanelPosition;
}) => {
  const client = useMikro();
  const [instance, setInstance] = React.useState<ReactFlowInstance<GraphNode, GraphEdge> | null>(null);
  // Simplified by default: residents inside their space, pyramid levels
  // hidden, look-alike tiles folded into one. The switch shows it all.
  const [simplified, setSimplified] = React.useState(true);

  const [start] = React.useState(() => initialCoordinates(graph, maxDepth));
  const [state, setState] = React.useState<CoordinateState>(start.state);
  // A refetch of the same root folds in.
  const merged = React.useRef(graph);
  React.useEffect(() => {
    if (merged.current === graph) return;
    merged.current = graph;
    setState((current) => mergeCoordinates(current, graph, start.complete));
  }, [graph, start]);

  /** Every space one transformation away from `key`, either way, merged in: `key` is then walked. */
  const load = React.useCallback(
    async (key: string) => {
      const { data } = await client.query<GetCoordinateGraphQuery, GetCoordinateGraphQueryVariables>({
        query: GetCoordinateGraphDocument,
        variables: { coordinateSystem: key, maxDepth: 1 },
        // Each answer is merged into the graph once; caching it would only
        // keep a second copy.
        fetchPolicy: "no-cache",
      });
      setState((latest) => mergeCoordinates(latest, data.coordinateGraph, [key]));
    },
    [client],
  );

  /** Where every node is drawn right now, kept by the tween. */
  const onScreen = React.useRef(new Map<string, { x: number; y: number }>());
  const exploration = useExploration({
    onScreen,
    graph: state,
    initialUnfolded: () => start.unfolded,
    walkState: (key) => coordinateWalkState(state, key),
    load,
    errorTitle: "Couldn't load more of the coordinate graph",
  });
  const { picture, sides, expanding, toggleNode, controlOf, settle } = exploration;

  const drawnGraph = React.useMemo(() => toCoordinateGraph(picture), [picture]);
  const built = React.useMemo(() => buildGraph(drawnGraph, simplified), [drawnGraph, simplified]);
  const [positioned, setPositioned] = React.useState<Positioned | null>(null);

  /**
   * Lay the drawn graph out: warm, from where everything is on screen, so
   * what was drawn stays put while what is new finds room (`forceLayout`).
   * Quick enough to run here (a few ms for a typical neighbourhood, under
   * 200ms at 600 nodes), so there is no "laying out" state at all.
   */
  React.useEffect(() => {
    const { nodes: rawNodes, edges: rawEdges } = built;
    const half = NODE_DIAMETER / 2;
    const previous = new Map(
      [...onScreen.current].map(([id, at]) => [id, { x: at.x + half, y: at.y + half }]),
    );
    // The root first: on a cold start it is the middle the rest grows from.
    const order = [...rawNodes].sort(
      (a, b) => Number(b.type === "coordinateSystem" && b.data.isRoot) - Number(a.type === "coordinateSystem" && a.data.isRoot),
    );
    const centres = forceLayout({
      nodes: order.map((node) => node.id),
      edges: rawEdges.map((edge) => ({
        source: edge.source,
        target: edge.target,
        ...(edge.id.startsWith(RESIDENCY_PREFIX) ? RESIDENCY_SPRING : TRANSFORMATION_SPRING),
      })),
      previous,
    });
    const { positions, origin } = exploration.placed(
      new Map([...centres].map(([id, at]) => [id, { x: at.x - half, y: at.y - half }])),
    );
    const at = (id: string) => positions.get(id) ?? { x: 0, y: 0 };
    // Which side each edge attaches to, from where its ends landed. Same size
    // for every node, so the centre is the position plus one radius.
    const centre = (id: string) => ({ x: at(id).x + half, y: at(id).y + half });
    setPositioned({
      // A fixed footprint, so React Flow can frame the graph before it has
      // measured anything.
      nodes: rawNodes.map((node) => ({ ...node, position: at(node.id), width: NODE_DIAMETER, height: NODE_DIAMETER })),
      edges: rawEdges.map((edge) => {
        const from = centre(edge.source);
        const to = centre(edge.target);
        const sides = facingHandles(to.x - from.x, to.y - from.y);
        return { ...edge, sourceHandle: sourceHandleId(sides.source), targetHandle: targetHandleId(sides.target) };
      }),
      origin,
    });
    // `placed` is stable; `onScreen` is a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built]);

  // Each layout moves in from what is on screen: spaces slide aside, new ones
  // grow out of the space that was unfolded, folded ones go back into it.
  const tween = useTween(positioned, onScreen);

  // Frame everything the first time.
  const drawn = tween.nodes.length > 0;
  React.useEffect(() => {
    if (drawn && instance) settle(instance);
  }, [drawn, instance, settle]);

  // What changes on every click (the spinner, what is left to unfold) is laid
  // onto the positioned nodes here, so it never triggers a layout.
  const nodes = React.useMemo(
    () =>
      tween.nodes.map((node): GraphNode => {
        if (node.type !== "coordinateSystem") return node;
        // A folded node stands for every space alike: it unfolds them all.
        const keys = (node.data.group ?? [node.data.system]).map((member) => member.id);
        return {
          ...node,
          data: {
            ...node.data,
            explore: {
              keys,
              control: combineControls(keys.flatMap((key) => [controlOf(key, "up"), controlOf(key, "down")])),
              // Simplified, some of what a space unfolds is hidden (pyramid
              // levels): a count would promise more than appears.
              showCount: !simplified,
              busy: keys.some((key) => key in expanding),
              onToggle: toggleNode,
            },
          },
        };
      }),
    // `state` and `sides` are what `controlOf` reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tween.nodes, expanding, state, sides, controlOf, toggleNode, simplified],
  );

  const counts = React.useMemo(() => {
    const systems = Object.values(picture.nodes);
    return {
      systems: systems.length,
      residents: systems.reduce((sum, system) => sum + system.residents.length, 0),
      transformations: Object.keys(picture.edges).length,
      folded: Object.keys(state.nodes).length - systems.length,
      broken: Object.keys(state.broken).length,
    };
  }, [picture, state]);

  const drawnSystems = React.useMemo(
    () => built.nodes.filter((node) => node.type === "coordinateSystem").length,
    [built],
  );

  return (
    // `text-muted-foreground` on the wrapper is load-bearing: the edges stroke
    // with `currentColor`, so this is what colours them.
    <div style={{ width: "100%", height: "100%" }} className="relative text-muted-foreground">
      <ReactFlow<GraphNode, GraphEdge>
        nodes={nodes}
        edges={tween.edges}
        nodeTypes={nodeTypes}
        onNodesChange={tween.onNodesChange}
        onNodeClick={(_, node) => {
          // A space unfolds (every space one transformation away joins the
          // picture) or folds back. A resident is not a place to walk from.
          if (node.type === "coordinateSystem") toggleNode(node.data.explore?.keys ?? [node.id]);
        }}
        onInit={setInstance}
        defaultEdgeOptions={{ type: "default" }}
        nodesConnectable={false}
        minZoom={0.1}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} size={1} />
        <Controls showInteractive={false} />
        <Panel position="bottom-center" className="flex items-center gap-2">
          <SimplifyToggle
            simplified={simplified}
            onChange={setSimplified}
            systems={counts.systems}
            drawn={drawnSystems}
          />
          {exploration.canFoldAll && (
            <span className="rounded-md border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
              <FoldAllButton name={state.rootSystem.name} onClick={() => exploration.foldAll()} />
            </span>
          )}
        </Panel>
        <Panel position={legendPosition}>
          <Legend
            systems={counts.systems}
            residents={counts.residents}
            transformations={counts.transformations}
            folded={counts.folded}
            dropped={counts.broken + built.dropped}
          />
        </Panel>
      </ReactFlow>
    </div>
  );
};

export default CoordinateGraphFlow;
