import { forceLayout, layeredLayout, radialLayout, sizeOf } from "@/core/graphlayout";
import { Node, Position } from "@xyflow/react";

import {
  CategoryNodePositionInput,
  EntityDescriptorFragment,
  GraphFragment,
  ListEntityCategoryFragment,
} from "@/kraph/api/graphql";
import {
  MarkerType
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import EntityRoleEdge from "./edges/EntityRoleEdge";
import ReagentRoleEdge from "./edges/ReagentRoleEdge";
import RelationEdge from "./edges/RelationEdge";
import "./index.css";
import EntityCategoryBuilderNode from "./nodes/builder/EntityCategoryBuilderNode";
import NaturalEventCategoryBuilderNode from "./nodes/builder/NaturalEventCategoryBuilderNode";
import ProtocolEventCategoryBuilderNode from "./nodes/builder/ProtocolEventCategoryBuilderNode";
import ReagentCategoryBuilderNode from "./nodes/builder/ReagentCategoryBuilderNode";
import GenericCategoryNode from "./nodes/EntityCategoryNode";
import NaturalEventNode from "./nodes/NaturalEventCategoryNode";
import ProtocolEventNode from "./nodes/ProtocolEventCategoryNode";
import ReagentCategoryNode from "./nodes/ReagentCategoryNode";
import {
  MyEdge,
  MyNode
} from "./types";
import RelationBuilderEdge from "./edges/builder/RelationBuilderEdge";
import EntityRoleBuilderEdge from "./edges/builder/EntityRoleBuilderEdge";
import ReagentRoleBuilderEdge from "./edges/builder/ReagentRoleBuilderEdge";

export const ontologyToNodes = (graph: GraphFragment): MyNode[] => {
  const genericNodes = graph.entityCategories.map((entity) => ({
    id: entity.id,
    position: {
      x: entity.positionX || 300,
      y: entity.positionY || 300,
    },
    height: entity.height || 100,
    width: entity.width || 100,
    data: entity,
    type: "entitycategory" as const,
  }));

  const protocolEventCategory = graph.protocolEventCategories.map(
    (entity) => ({
      id: entity.id,
      position: {
        x: entity.positionX || 300,
        y: entity.positionY || 300,
      },
      height: entity.height || 100,
      width: entity.width || 100,
      data: entity,
      type: "protocoleventcategory" as const,
    }),
  );

  const naturalEventCategory = graph.naturalEventCategories.map(
    (entity) => ({
      id: entity.id,
      position: {
        x: entity.positionX || 300,
        y: entity.positionY || 300,
      },
      height: entity.height || 100,
      width: entity.width || 100,
      data: entity,
      type: "naturaleventcategory" as const,
    }),
  );

  return [
    ...genericNodes,
    ...protocolEventCategory,
    ...naturalEventCategory,
  ];
};

// Tags are gone from the schema, so a descriptor now selects categories by key
// alone. An empty descriptor still matches everything.
const buildEntityFilter = (descriptor: EntityDescriptorFragment) => {
  return (cat: ListEntityCategoryFragment) => {
    if (descriptor.keys && descriptor.keys.length > 0) {
      return descriptor.keys.some((key) => key == cat.key);
    }

    return true;
  };
};

export const ontologyToEdges = (graph: GraphFragment) => {
  const edges: MyEdge[] = [];

  graph.relationCategories.forEach((cat) => {
    const source_nodes = graph.entityCategories.filter(buildEntityFilter(cat.sourceDescriptor)).map((c) => c.id);
    const target_nodes = graph.entityCategories.filter(buildEntityFilter(cat.targetDescriptor)).map((c) => c.id);

    for (const source of source_nodes) {
      for (const target of target_nodes) {
    edges.push({
          id: `${cat.id}`,
          source: source,
          target: target,
          data: cat,
          type: "relation" as const,
      markerEnd: {
        type: MarkerType.Arrow,
      },
    });
  }
}


  });

  return edges;
};

export const NODE_TYPES = {
  entitycategory: GenericCategoryNode,
  naturaleventcategory: NaturalEventNode,
  protocoleventcategory: ProtocolEventNode,
  reagentcategory: ReagentCategoryNode,
};

export const BUILDER_NODE_TYPES = {
  entitycategory: EntityCategoryBuilderNode,
  naturaleventcategory: NaturalEventCategoryBuilderNode,
  protocoleventcategory: ProtocolEventCategoryBuilderNode,
  reagentcategory: ReagentCategoryBuilderNode,
};


export const EDGE_TYPES = {
  relation: RelationEdge,
  entityrole: EntityRoleEdge,
  reagentrole: ReagentRoleEdge,
};

export const BUILDER_EDGE_TYPES = {
  relation: RelationBuilderEdge,
  entityrole: EntityRoleBuilderEdge,
  reagentrole: ReagentRoleBuilderEdge,
};



export function calculateMidpoint(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
) {
  return {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2,
  };
}

export const nodeToNodeInput = (node: MyNode) => {
  // We only update the positions of the node the rest is not needed
  return {
    id: node.id,
    positionX: node.position.x,
    positionY: node.position.y,
    height: node.height,
    width: node.width,
  };
};

export const nodeToNodePositionInput = (
  node: MyNode,
): CategoryNodePositionInput | null => {
  return {
    category: node.id,
    positionX: node.position.x,
    positionY: node.position.y,
    height: node.height,
    width: node.width,
  };
};

/**
 * The layouts the designers offer (`core/graphlayout`): springs and
 * repulsion, layers left to right, a top-down tree, and rings around the first
 * node. Each places every node from scratch.
 */
export type DesignerLayout = "force" | "layered" | "tree" | "circle";
export const DESIGNER_LAYOUTS: { kind: DesignerLayout; label: string }[] = [
  { kind: "force", label: "Force" },
  { kind: "layered", label: "Layered" },
  { kind: "tree", label: "Tree" },
  { kind: "circle", label: "Circle" },
];

export const layoutDesigner = <N extends Node>(
  kind: DesignerLayout,
  nodes: N[],
  edges: { source: string; target: string }[],
): N[] => {
  const sized = nodes.map((node) => ({ id: node.id, ...sizeOf(node) }));
  let placed: Map<string, { x: number; y: number }>;
  switch (kind) {
    case "layered":
      placed = layeredLayout({ nodes: sized, edges, direction: "RIGHT", layerGap: 100, nodeGap: 100 });
      break;
    case "tree":
      placed = layeredLayout({ nodes: sized, edges, direction: "DOWN", layerGap: 100, nodeGap: 60 });
      break;
    case "circle":
      placed = radialLayout({ nodes: sized, edges, root: nodes[0]?.id ?? "", ringGap: 200, nodeGap: 50 });
      break;
    case "force": {
      const centres = forceLayout({
        nodes: sized.map((node) => ({ id: node.id, radius: Math.hypot(node.width, node.height) / 2 })),
        edges: edges.map((edge) => ({ source: edge.source, target: edge.target, length: 250, strength: 0.4 })),
        charge: 1500,
        range: 800,
        gap: 40,
      });
      placed = new Map(
        sized.map((node) => {
          const at = centres.get(node.id)!;
          return [node.id, { x: at.x - node.width / 2, y: at.y - node.height / 2 }];
        }),
      );
      break;
    }
  }
  return nodes.map((node) => ({ ...node, position: placed.get(node.id) ?? node.position }));
};

export const hashGraph = (graph: GraphFragment) => {
  return JSON.stringify(graph);
};

// this helper function returns the intersection point
// of the line between the center of the intersectionNode and the target node
function getNodeIntersection(intersectionNode, targetNode) {
  // https://math.stackexchange.com/questions/1724792/an-algorithm-for-finding-the-intersection-point-between-a-center-of-vision-and-a
  const { width: intersectionNodeWidth, height: intersectionNodeHeight } =
    intersectionNode.measured;
  const intersectionNodePosition = intersectionNode.internals.positionAbsolute;
  const targetPosition = targetNode.internals.positionAbsolute;

  const w = intersectionNodeWidth / 2;
  const h = intersectionNodeHeight / 2;

  const x2 = intersectionNodePosition.x + w;
  const y2 = intersectionNodePosition.y + h;
  const x1 = targetPosition.x + targetNode.measured.width / 2;
  const y1 = targetPosition.y + targetNode.measured.height / 2;

  const xx1 = (x1 - x2) / (2 * w) - (y1 - y2) / (2 * h);
  const yy1 = (x1 - x2) / (2 * w) + (y1 - y2) / (2 * h);
  const a = 1 / (Math.abs(xx1) + Math.abs(yy1) || 1);
  const xx3 = a * xx1;
  const yy3 = a * yy1;
  const x = w * (xx3 + yy3) + x2;
  const y = h * (-xx3 + yy3) + y2;

  return { x, y };
}

// returns the position (top,right,bottom or right) passed node compared to the intersection point
function getEdgePosition(node, intersectionPoint) {
  const n = { ...node.internals.positionAbsolute, ...node };
  const nx = Math.round(n.x);
  const ny = Math.round(n.y);
  const px = Math.round(intersectionPoint.x);
  const py = Math.round(intersectionPoint.y);

  if (px <= nx + 1) {
    return Position.Left;
  }
  if (px >= nx + n.measured.width - 1) {
    return Position.Right;
  }
  if (py <= ny + 1) {
    return Position.Top;
  }
  if (py >= n.y + n.measured.height - 1) {
    return Position.Bottom;
  }

  return Position.Top;
}

// returns the parameters (sx, sy, tx, ty, sourcePos, targetPos) you need to create an edge
export function getEdgeParams(source, target) {
  const sourceIntersectionPoint = getNodeIntersection(source, target);
  const targetIntersectionPoint = getNodeIntersection(target, source);

  const sourcePos = getEdgePosition(source, sourceIntersectionPoint);
  const targetPos = getEdgePosition(target, targetIntersectionPoint);

  return {
    sx: sourceIntersectionPoint.x,
    sy: sourceIntersectionPoint.y,
    tx: targetIntersectionPoint.x,
    ty: targetIntersectionPoint.y,
    sourcePos,
    targetPos,
  };
}


export const identifierToNodeAgeName = (identifier: string) => {
  return identifier.replace("@", "").replace("/", "_").toUpperCase();
}

export const labelToNodeAgeName = (label: string) => {
  return label.replace(" ", "_").toUpperCase();
}


export const labelToEdgeAgeName = (label: string) => {
  return label.replace(" ", "_").toLowerCase();
}
