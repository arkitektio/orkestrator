import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MikroCoordinateSystem } from "@/core/linkers";
import { reportError } from "@/core/notify";
import {
  AxisType,
  CreatableTransformKind,
  PartKind,
  PlacementValidity,
  useCreateCoordinateSystemMutation,
  useCreateTransformationMutation,
} from "../../../api/graphql";
import { useSceneWorld } from "../../scene/sceneHost";
import { describeSession } from "../math/constraints";
import { planDraftEdge } from "../math/draftEdge";
import { fitLandmarks } from "../math/solvers";
import { useRegistration, useRegistrationApi } from "../store/context";
import { completePairs } from "../store/registrationStore";
import { axisOrderOf, useStagingPair } from "./context";

/**
 * Where the alignment goes when it is created.
 *  - `into`: one edge, the moving system → the fixed one.
 *  - `shared`: a new shared coordinate system with the fixed system's axes,
 *    both registered into it in the same call — the fixed one as it is, the
 *    moving one by the alignment.
 */
export type StagingOutcome = "into" | "shared";

const REFETCH = { refetchQueries: ["GetCoordinateSystem", "GetCoordinateGraph"] };

/** The draft as the edge Create would write, and Create itself. Nothing is written before it. */
export const useStagingSave = () => {
  const api = useRegistrationApi();
  const pair = useStagingPair();
  const world = useSceneWorld();
  const navigate = useNavigate();
  const delta = useRegistration((state) => state.gestureStart ?? state.delta);
  const constraint = useRegistration((state) => state.constraint);
  const landmarks = useRegistration((state) => state.landmarks);
  const [outcome, setOutcome] = useState<StagingOutcome>("into");
  const [sharedName, setSharedName] = useState(`${pair.fixed.name} + ${pair.moving.name}`);

  const plan = useMemo(
    () =>
      planDraftEdge({
        delta,
        correspondence: pair.correspondence,
        worldSpatial: world.spatialTriple,
        inputOrder: axisOrderOf(pair.moving),
        outputOrder: axisOrderOf(pair.fixed),
      }),
    [delta, pair, world.spatialTriple],
  );

  const name = useMemo(() => {
    const pairs = completePairs(landmarks);
    const fit = pairs.length ? fitLandmarks(pairs, constraint) : null;
    return describeSession({
      constraint,
      landmarkPairs: pairs.length || undefined,
      rms: fit?.ok ? fit.rms : null,
      unit: world.unit === "px" ? null : world.unit,
    });
  }, [landmarks, constraint, world.unit]);

  const [createEdge] = useCreateTransformationMutation();
  const [createSystem] = useCreateCoordinateSystemMutation();

  const create = useCallback(async () => {
    if (!plan.ok) return;
    const store = api.getState();
    if (store.session?.phase !== "editing") return;
    store.markSaving();
    const transform = {
      kind: CreatableTransformKind.ByDimension,
      parts: plan.transform.parts.map((part) => ({ ...part, kind: part.kind as PartKind })),
    };
    try {
      if (outcome === "into") {
        await createEdge({
          variables: {
            input: {
              input: pair.moving.id,
              output: pair.fixed.id,
              name,
              validity: PlacementValidity.Manual,
              transform,
            },
          },
          ...REFETCH,
        });
        navigate(MikroCoordinateSystem.linkBuilder(pair.fixed.id));
      } else {
        const result = await createSystem({
          variables: {
            input: {
              name: sharedName.trim(),
              axes: [...pair.fixed.axes]
                .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                .map((axis) => ({
                  name: axis.name,
                  type: axis.type as AxisType,
                  unit: axis.unit ?? null,
                  longName: axis.longName ?? null,
                })),
              registrations: [
                {
                  coordinateSystem: pair.fixed.id,
                  validity: PlacementValidity.Manual,
                  transform: { kind: CreatableTransformKind.Identity },
                },
                { coordinateSystem: pair.moving.id, name, validity: PlacementValidity.Manual, transform },
              ],
            },
          },
          ...REFETCH,
        });
        const created = result.data?.createCoordinateSystem.id;
        navigate(MikroCoordinateSystem.linkBuilder(created ?? pair.fixed.id));
      }
    } catch (cause) {
      reportError(cause, outcome === "into" ? "Couldn't create the registration" : "Couldn't create the coordinate system");
      api.getState().markEditing();
    }
  }, [api, plan, outcome, pair, name, sharedName, createEdge, createSystem, navigate]);

  return { plan, outcome, setOutcome, sharedName, setSharedName, create };
};
