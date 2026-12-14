import { Background, Controls, type Edge, MarkerType, Panel, ReactFlow, type ReactFlowInstance } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import React from "react";
import { useNavigate } from "react-router-dom";
import { type EntityGraphFragment, EntityGraphLineage } from "../../api/graphql";
import { facingHandles, sourceHandleId, targetHandleId } from "../coordinates/handles";
import { useTween } from "../explore/useTween";
import { GraphSelection, StackSelection } from "./GraphSelection";
import { INCLUDE, type PicEdge, relationsPicture, spineOf } from "./pictures";
import { circleNodeTypes, type CircleType } from "./RelationNodes";
import { FOOTPRINT, relationsLayout } from "./relationsLayout";
import { useEntityGraph } from "./useEntityGraph";

type XY = { x: number; y: number };

const arrow = { type: MarkerType.ArrowClosed, width: 12, height: 12, color: "currentColor" };

const LINE: Record<PicEdge["style"], React.CSSProperties> = {
  part: { strokeWidth: 1.5 },
  relation: { strokeWidth: 1.5, strokeDasharray: "5 3", stroke: "var(--primary)" },
};

const half = FOOTPRINT / 2;

/**
 * The timeless graph around an entity, an event or a project's members
 * (`relationsPicture`), drawn as the coordinate graph is: circles a force
 * layout spreads out, with no axis and no layers, because nothing in it came
 * before anything else. A solid line joins a whole to its parts, a dashed
 * coloured one is a curated relation, labelled as its source reads it, with
 * an arrow when it reads differently from the other end. What happened (made
 * from, went through) is the lineage, never drawn here.
 *
 * A circle with a "+" is clicked to ask the server what is around it, merged
 * in (it stays put; the rest makes room); clicking it again folds that away. A
 * stack of parts opens into each of them on click. Shift-click only selects.
 */
export const RelationsGraphFlow = ({ answer }: { answer: EntityGraphFragment }) => {
  const navigate = useNavigate();
  const { state, loading, origin, toggle } = useEntityGraph(answer, INCLUDE.relations, EntityGraphLineage.Both);
  const [instance, setInstance] = React.useState<ReactFlowInstance<CircleType, Edge> | null>(null);
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);

  const picture = React.useMemo(() => relationsPicture(state, opened), [state, opened]);
  const pics = React.useMemo(() => new Map(picture.nodes.map((pic) => [pic.id, pic])), [picture]);
  const spine = React.useMemo(() => spineOf(state, picture), [state, picture]);

  const activate = (id: string) => {
    const pic = pics.get(id);
    if (!pic || loading) return;
    if (pic.type === "group") {
      origin.current = id;
      setOpened((current) => new Set([...current, id]));
      return;
    }
    toggle(id);
  };

  // Laid out again only when the picture changes; warm from what is on screen (top-left there, centres here).
  const onScreen = React.useRef(new Map<string, XY>());
  const layout = React.useMemo(() => {
    const previous = new Map([...onScreen.current].map(([id, at]) => [id, { x: at.x + half, y: at.y + half }]));
    const centres = relationsLayout(picture, state.roots, previous);
    const centre = (id: string) => centres.get(id) ?? { x: 0, y: 0 };
    const lit = (id: string) => spine.edges.has(id);
    const from = origin.current ? (onScreen.current.get(origin.current) ?? null) : null;
    origin.current = null;
    return {
      nodes: picture.nodes.map(
        (pic): CircleType => ({
          id: pic.id,
          type: "circle",
          position: { x: centre(pic.id).x - half, y: centre(pic.id).y - half },
          width: FOOTPRINT,
          height: FOOTPRINT,
          data: {
            pic,
            selected: false,
            unfolded: false,
            loading: false,
            onSpine: spine.nodes.has(pic.id),
            quiet: spine.nodes.size > 0 && !spine.nodes.has(pic.id),
          },
        }),
      ),
      edges: picture.edges.map((edge): Edge => {
        const a = centre(edge.source);
        const b = centre(edge.target);
        // Lines leave towards where the other end landed: a force layout has no "down".
        const sides = facingHandles(b.x - a.x, b.y - a.y);
        const relation = edge.style === "relation";
        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: sourceHandleId(sides.source),
          targetHandle: targetHandleId(sides.target),
          type: "default",
          label: edge.label,
          labelStyle: { fontSize: 10, fill: relation ? "var(--primary)" : "currentColor" },
          labelBgStyle: { fill: "var(--background)", fillOpacity: 0.9 },
          labelBgPadding: [4, 2],
          // Never raised: an edge above the nodes would draw across the circles.
          style: lit(edge.id)
            ? { ...LINE[edge.style], stroke: "var(--primary)", strokeWidth: 2.5 }
            : { ...LINE[edge.style], stroke: LINE[edge.style].stroke ?? "currentColor", opacity: spine.edges.size && !relation ? 0.6 : 1 },
          markerEnd: relation ? (edge.directed ? { ...arrow, color: "var(--primary)" } : undefined) : lit(edge.id) ? { ...arrow, color: "var(--primary)" } : arrow,
        };
      }),
      origin: from,
    };
  }, [picture, spine, origin, state.roots]);

  const tween = useTween(layout, onScreen);

  // Frame everything once, when the first picture is drawn.
  const framed = React.useRef(false);
  React.useEffect(() => {
    if (framed.current || !instance || tween.nodes.length === 0) return;
    framed.current = true;
    requestAnimationFrame(() => instance.fitView({ padding: 0.2, maxZoom: 1.1 }));
  }, [instance, tween.nodes.length]);

  const nodes = React.useMemo(
    () =>
      tween.nodes.map((node) => ({
        ...node,
        data: { ...node.data, selected: node.id === selected, unfolded: state.unfolded.includes(node.id), loading: loading === node.id },
      })),
    [tween.nodes, selected, state.unfolded, loading],
  );

  const things = picture.nodes.reduce((n, pic) => n + (pic.type === "thing" ? 1 : pic.members.length), 0);
  const relations = picture.edges.filter((edge) => edge.style === "relation").length;
  const pic = selected ? pics.get(selected) : undefined;

  return (
    // `text-muted-foreground` colours the lines, which stroke with currentColor.
    <div className="relative h-full w-full text-muted-foreground">
      <ReactFlow<CircleType, Edge>
        nodes={nodes}
        edges={tween.edges}
        nodeTypes={circleNodeTypes}
        onInit={setInstance}
        onNodeClick={(event, node) => {
          setSelected(node.id);
          if (!event.shiftKey) activate(node.id);
        }}
        onPaneClick={() => setSelected(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        onlyRenderVisibleElements
        minZoom={0.1}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} size={1} />
        <Controls showInteractive={false} />
        <Panel position="bottom-left" className="!ml-12">
          <div className="flex flex-col gap-0.5 rounded-md border bg-background/80 px-2 py-1 text-[10px] backdrop-blur">
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <svg width="18" height="6" aria-hidden>
                  <line x1="0" y1="3" x2="18" y2="3" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                has part
              </span>
              <span className="flex items-center gap-1 text-primary">
                <svg width="18" height="6" aria-hidden>
                  <line x1="0" y1="3" x2="18" y2="3" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 3" />
                </svg>
                relation
              </span>
              <span>timeless: what happened is in the lineage</span>
            </span>
            <span>
              {things} {things === 1 ? "thing" : "things"}, {relations} {relations === 1 ? "relation" : "relations"}
            </span>
            {state.truncated && <span>Not everything is shown. Click a circle with a + to load what is around it.</span>}
          </div>
        </Panel>
        {pic && (
          <Panel position="top-right">
            {pic.type === "group" ? (
              <StackSelection members={pic.members} onClose={() => setSelected(null)} />
            ) : (
              <GraphSelection
                node={pic.node}
                isRoot={state.roots.includes(pic.id)}
                unfolded={state.unfolded.includes(pic.id)}
                onToggle={() => toggle(pic.id)}
                onClose={() => setSelected(null)}
                onGo={(path) => navigate(path)}
                view="relations"
              />
            )}
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
};

export default RelationsGraphFlow;
