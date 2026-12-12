import { layeredLayout } from "@/core/graphlayout";
import { Background, Controls, type Edge, MarkerType, Panel, ReactFlow, type ReactFlowInstance } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import React from "react";
import { useNavigate } from "react-router-dom";
import { type EntityGraphFragment, EntityGraphLineage } from "../../api/graphql";
import { useTween } from "../explore/useTween";
import { nodeTypes, sizeOfPic, type TileType } from "./EntityGraphNodes";
import { GraphSelection, StackSelection } from "./GraphSelection";
import { centerOnSpine, INCLUDE, partsPicture, type PicEdge, spineOf } from "./pictures";
import { useEntityGraph } from "./useEntityGraph";

type XY = { x: number; y: number };

const arrow = { type: MarkerType.ArrowClosed, width: 12, height: 12, color: "currentColor" };

const LINE: Record<PicEdge["style"], React.CSSProperties> = {
  part: { strokeWidth: 1.5 },
  relation: { strokeWidth: 1.25, strokeDasharray: "2 3", stroke: "var(--primary)" },
};

/**
 * What is made of what around an entity, an event or a project's members
 * (`partsPicture`): a tree, whole above part, laid out in layers downwards,
 * the start's chain of wholes down the middle.
 *
 * A tile with a "+" is clicked to ask the server what is around it, merged
 * in; clicking it again folds that away. A stack of parts opens into each of
 * them on click. Shift-click only selects.
 */
export const EntityGraphFlow = ({ answer }: { answer: EntityGraphFragment }) => {
  const navigate = useNavigate();
  const { state, loading, origin, toggle } = useEntityGraph(answer, INCLUDE.parts, EntityGraphLineage.Both);
  const [instance, setInstance] = React.useState<ReactFlowInstance<TileType, Edge> | null>(null);
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);

  const picture = React.useMemo(() => partsPicture(state, opened), [state, opened]);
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

  // Laid out again only when the picture changes; warm from what is on screen.
  const onScreen = React.useRef(new Map<string, XY>());
  const layout = React.useMemo(() => {
    const sizes = new Map(picture.nodes.map((pic) => [pic.id, sizeOfPic(pic)]));
    const placed = centerOnSpine(
      layeredLayout({
        nodes: picture.nodes.map((pic) => ({ id: pic.id, ...sizeOfPic(pic) })),
        edges: picture.edges.filter((edge) => edge.layout),
        direction: "DOWN",
        layerGap: 56,
        nodeGap: 32,
        previous: onScreen.current,
      }),
      sizes,
      spine.nodes,
      32,
    );
    const lit = (id: string) => spine.edges.has(id);
    const from = origin.current ? (onScreen.current.get(origin.current) ?? null) : null;
    origin.current = null;
    return {
      nodes: picture.nodes.map(
        (pic): TileType => ({
          id: pic.id,
          type: "tile",
          position: placed.get(pic.id) ?? { x: 0, y: 0 },
          ...sizeOfPic(pic),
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
      edges: picture.edges.map(
        (edge): Edge => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: edge.style === "relation" ? "default" : "smoothstep",
          label: edge.label,
          labelStyle: { fontSize: 10, fill: "currentColor" },
          labelBgStyle: { fill: "var(--background)", fillOpacity: 0.9 },
          labelBgPadding: [4, 2],
          zIndex: lit(edge.id) ? 1 : 0,
          style: lit(edge.id)
            ? { ...LINE[edge.style], stroke: "var(--primary)", strokeWidth: 2.5 }
            : { ...LINE[edge.style], stroke: LINE[edge.style].stroke ?? "currentColor", opacity: spine.edges.size ? 0.5 : 1 },
          markerEnd: edge.style === "relation" ? undefined : lit(edge.id) ? { ...arrow, color: "var(--primary)" } : arrow,
        }),
      ),
      origin: from,
    };
  }, [picture, spine, origin]);

  const tween = useTween(layout, onScreen);

  // Frame the start's chain once, when the first picture is drawn (everything, when there is none).
  const framed = React.useRef(false);
  React.useEffect(() => {
    if (framed.current || !instance || tween.nodes.length === 0) return;
    framed.current = true;
    const path = [...spine.nodes].map((id) => ({ id }));
    requestAnimationFrame(() => instance.fitView({ padding: 0.2, maxZoom: 1.1, ...(path.length ? { nodes: path } : {}) }));
  }, [instance, tween.nodes.length, spine]);

  const nodes = React.useMemo(
    () =>
      tween.nodes.map((node) => ({
        ...node,
        data: { ...node.data, selected: node.id === selected, unfolded: state.unfolded.includes(node.id), loading: loading === node.id },
      })),
    [tween.nodes, selected, state.unfolded, loading],
  );

  const things = picture.nodes.reduce((n, pic) => n + (pic.type === "thing" ? 1 : pic.members.length), 0);
  const pic = selected ? pics.get(selected) : undefined;

  return (
    // `text-muted-foreground` colours the lines, which stroke with currentColor.
    <div className="relative h-full w-full text-muted-foreground">
      <ReactFlow<TileType, Edge>
        nodes={nodes}
        edges={tween.edges}
        nodeTypes={nodeTypes}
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
            <span>
              {things} {things === 1 ? "thing" : "things"}
            </span>
            {state.truncated && <span>Not everything is shown. Click a tile with a + to load what is around it.</span>}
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
                view="parts"
              />
            )}
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
};

export default EntityGraphFlow;
