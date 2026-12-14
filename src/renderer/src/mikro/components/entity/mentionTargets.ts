import type { ApolloClient } from "@apollo/client";
import {
  ClassMentionFilter,
  ClassVerb,
  EnsureMentionAnchorDocument,
  type EnsureMentionAnchorMutation,
  type EnsureMentionAnchorMutationVariables,
  InstanceMentionFilter,
  InstanceVerb,
  LineageNodeKind,
  type MentionSourceInput,
} from "../../api/graphql";

/** The data a mention can be said from, by the structure it is on the page. */
export type MentionTarget = { kind: "dataset" | "table" | "sparse" | "annotation" | "scalar"; id: string };

export const TARGET_KIND_BY_IDENTIFIER: Record<string, MentionTarget["kind"]> = {
  "@mikro/arraydataset": "dataset",
  "@mikro/tabledataset": "table",
  "@mikro/sparsedataset": "sparse",
  "@mikro/annotation": "annotation",
  "@mikro/scalardataset": "scalar",
};

export const MENTION_IDENTIFIERS = Object.keys(TARGET_KIND_BY_IDENTIFIER);

export const targetOf = (identifier: string, id: string): MentionTarget | undefined => {
  const kind = TARGET_KIND_BY_IDENTIFIER[identifier];
  return kind ? { kind, id } : undefined;
};

/** Where a target starts a lineage walk (`subjects`, `measured`). */
export const LINEAGE_KIND: Record<MentionTarget["kind"], LineageNodeKind> = {
  dataset: LineageNodeKind.Dataset,
  table: LineageNodeKind.TableDataset,
  sparse: LineageNodeKind.SparseDataset,
  scalar: LineageNodeKind.ScalarDataset,
  annotation: LineageNodeKind.Annotation,
};

/** How far up its lineage a page looks for what its data is about. */
export const SUBJECTS_UP = 4;

/** A shape shows where a thing is; everything else says something about it. */
export const instanceVerbOf = (target: MentionTarget): InstanceVerb =>
  target.kind === "annotation" ? InstanceVerb.Marks : InstanceVerb.Measures;

/** A scalar is about one thing, never a kind. */
export const classVerbOf = (target: MentionTarget): ClassVerb | undefined => {
  if (target.kind === "scalar") return undefined;
  return target.kind === "annotation" ? ClassVerb.Classifies : ClassVerb.Labels;
};

export const instanceFilterOf = ({ kind, id }: MentionTarget): InstanceMentionFilter => {
  switch (kind) {
    case "dataset":
      return { dataset: id };
    case "table":
      return { tableDataset: id };
    case "sparse":
      return { sparseDataset: id };
    case "annotation":
      return { annotation: id };
    case "scalar":
      return { scalar: id };
  }
};

export const classFilterOf = (target: MentionTarget): ClassMentionFilter | undefined => {
  const { kind, id } = target;
  switch (kind) {
    case "dataset":
      return { dataset: id };
    case "table":
      return { tableDataset: id };
    case "sparse":
      return { sparseDataset: id };
    case "annotation":
      return { annotation: id };
    case "scalar":
      return undefined;
  }
};

/**
 * The mention's source. A container speaks through an anchor: the whole of it, or
 * one channel (`c`); the anchor is fetched or made first.
 */
export const resolveSource = async (
  client: ApolloClient<unknown>,
  target: MentionTarget,
  channel?: number | null,
): Promise<MentionSourceInput> => {
  if (target.kind === "annotation") return { annotation: target.id };
  if (target.kind === "scalar") return { scalar: target.id };
  const container = { dataset: { dataset: target.id }, table: { table: target.id }, sparse: { sparse: target.id } }[target.kind];
  const { data } = await client.mutate<EnsureMentionAnchorMutation, EnsureMentionAnchorMutationVariables>({
    mutation: EnsureMentionAnchorDocument,
    variables: {
      input: {
        ...container,
        anchor: { axisAnchors: channel == null ? [] : [{ axis: "c", value: channel }] },
      },
    },
  });
  if (!data) throw new Error("The anchor to mention from wasn't made");
  return { anchor: data.createCoordinateAnchor.id };
};

/** `"pyramidal cell"` → `PyramidalCell`: the one-word key a kind is stored under. */
export const kindKeyOf = (label: string): string =>
  label
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join("")
    .replace(/^[0-9]+/, "");
