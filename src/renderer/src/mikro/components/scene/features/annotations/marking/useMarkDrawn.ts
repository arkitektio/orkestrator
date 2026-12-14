import { useCallback } from "react";
import { reportError } from "@/core/notify";
import { type AnnotationKind, InstanceVerb, useCreateInstanceMentionMutation } from "@/mikro/api/graphql";
import { useRoiDrawingStoreApi } from "../roiDrawingStore";
import { markingLabel, marksDrawn } from "./markingTarget";

/** What a mark changes, wherever it is shown. */
const AFTER_MARK = ["MarkingOptions", "GetInstanceMentions", "GetEntity", "DataSubjects"];

/**
 * Marks run one after another, per scene. A target that makes its structure
 * on the first shape ("soma of a new Neuron") must be that structure for the
 * second shape too, even when the second is drawn before the first answers;
 * queued, the second reads the target the first left behind.
 */
const queues = new WeakMap<object, Promise<void>>();

/**
 * Says a confirmed shape is the armed marking target, if there is one and the
 * shape's kind is the one it was picked for. The shape is saved either way: a
 * failed mark reports itself and leaves the shape unmarked, to be linked from
 * its card.
 *
 * Reads the store at call time and subscribes to nothing, like
 * `useCreateSceneAnnotation`, which the hot brick layers mount.
 */
export const useMarkDrawn = () => {
  const drawingApi = useRoiDrawingStoreApi();
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: AFTER_MARK });

  return useCallback(
    (annotation: string, kind: AnnotationKind) => {
      if (!drawingApi.getState().markingTarget) return;
      const work = async () => {
        const target = drawingApi.getState().markingTarget;
        if (!target || !marksDrawn(target, kind)) return;
        const base = { verb: InstanceVerb.Marks, feature: target.feature, source: { annotation } };
        try {
          if (target.type === "existing") {
            // `place`: a structure part of nothing yet is placed in the sample the data measures.
            await mention({ variables: { input: { ...base, entity: target.entity, place: true } } });
            return;
          }
          // Made with the mark, in one transaction: a refused mark takes it back.
          const { data } = await mention({
            variables: { input: { ...base, newEntity: { kind: target.kind, partOf: target.within } } },
          });
          const made = data?.createInstanceMention.entity;
          // The rest of the shapes mark the one just made, unless the target moved on meanwhile.
          if (made && !target.every && drawingApi.getState().markingTarget === target) {
            drawingApi.getState().setMarkingTarget({
              type: "existing",
              entity: made.id,
              feature: target.feature,
              label: markingLabel(target.featureLabel, made.name),
              offeredFor: target.offeredFor,
            });
          }
        } catch (error) {
          reportError(error, { title: `Drawn, but not marked as ${target.label}`, id: "mark-drawn" });
        }
      };
      const next = (queues.get(drawingApi) ?? Promise.resolve()).then(work);
      queues.set(drawingApi, next);
    },
    [drawingApi, mention],
  );
};
