import type { DetailImplementationFragment } from "../api/graphql";

/**
 * The graph flow a deployed implementation runs: bound onto the flow runner's
 * `run_flow`. A Python flow is bound the same way under an interface of its own
 * and has no graph to draw.
 */
export const graphFlowOf = (
  implementation: Pick<DetailImplementationFragment, "interface" | "higherOrderConfig">,
): string | undefined =>
  implementation.interface.startsWith("pythonflow:")
    ? undefined
    : implementation.higherOrderConfig?.bound?.flow;
