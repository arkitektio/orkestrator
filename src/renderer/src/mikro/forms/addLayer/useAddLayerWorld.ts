import { useMemo } from "react";

import {
  useAddLayerLensCapabilitiesQuery,
  useAddLayerParentSpacesQuery,
  useAddLayerReachableQuery,
  useAddLayerWorldGraphQuery,
} from "@/mikro/api/graphql";

import type { Capabilities } from "./candidates";
import { stagedFromLayers } from "./engine";
import { graphFromComponent, parentSpaceIds } from "./spaceGraph";
import { capabilitiesFrom } from "./stageLens";

/**
 * What a scene's world reaches, as the Add layer and Add derived dialogs read it: the
 * scene (its world, its layers), the world's derivation graph with the parents of what it
 * holds, which lenses the server would draw there, and what is staged already.
 */
export const useAddLayerWorld = (scene: string) => {
  // The scene: its world, the server's own placeability answer (the set
  // `placeableIn` answers with, so the picker and the create mutations cannot
  // disagree about what is offerable), and what is already staged.
  const { data, loading } = useAddLayerReachableQuery({
    variables: { scene: scene },
  });
  const world = data?.scene.worldCoordinateSystem;

  // The world's component — every space it relates to, every edge between
  // them, who lives where — from which the picker walks the CHILDREN down
  // from the world: the grids registered into it, the derived datasets, crops
  // and levels landing in those, and so on. The structure every row and every
  // ranking is read off.
  const { data: componentData, loading: componentLoading } = useAddLayerWorldGraphQuery({
    variables: { world: world?.id ?? "", maxDepth: 6 },
    skip: !world,
  });
  const placeable = useMemo(
    () => new Set(world?.placedSystems.map((space) => space.id) ?? []),
    [world],
  );
  // The parents of what the world holds: the component stops at the world, so
  // their spaces are asked for on their own, the placeable ones only.
  const parentIds = useMemo(
    () =>
      componentData
        ? parentSpaceIds(graphFromComponent(componentData.coordinateGraph)).filter((id) => placeable.has(id))
        : [],
    [componentData, placeable],
  );
  const { data: parentData } = useAddLayerParentSpacesQuery({
    variables: { ids: parentIds },
    skip: parentIds.length === 0,
  });
  const graph = useMemo(
    () =>
      componentData
        ? graphFromComponent(componentData.coordinateGraph, parentData?.coordinateSystems ?? [])
        : undefined,
    [componentData, parentData],
  );

  // Which of those lenses the server would draw, and which of them are labels.
  // Asked of the SPACE, not the scene: every scene over one world offers the
  // same candidates, so a scene-shaped argument would ask for more than the
  // answer depends on.
  const { data: capabilityData } = useAddLayerLensCapabilitiesQuery({
    variables: { space: world?.id ?? "" },
    skip: !world,
  });

  const capabilities: Capabilities = useMemo(
    () => capabilitiesFrom(capabilityData),
    [capabilityData],
  );

  const staged = useMemo(
    () => stagedFromLayers(data?.scene.layers ?? []),
    [data?.scene.layers],
  );


  return { data, loading, world, componentLoading, placeable, graph, capabilities, staged };
};
