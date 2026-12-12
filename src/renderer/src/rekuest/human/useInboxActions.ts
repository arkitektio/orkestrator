import { useCompleteHumanTaskMutation, useDeclineHumanTaskMutation, useStartHumanTaskMutation } from "../api/graphql";

/** The board reads again after a move: the open list, and what was finished lately. */
const REFETCH = ["InboxTasks", "InboxDone"];

/**
 * Taking up, finishing and turning down a task given to you. Each rejects on a
 * refusal: the caller reports it (a card does, with `reportErrorAs`).
 */
export const useInboxActions = () => {
  const [start] = useStartHumanTaskMutation({ refetchQueries: REFETCH });
  const [complete] = useCompleteHumanTaskMutation({ refetchQueries: REFETCH });
  const [decline] = useDeclineHumanTaskMutation({ refetchQueries: REFETCH });
  return {
    start: (task: string) => start({ variables: { input: { task } } }),
    complete: (task: string, returns: Record<string, unknown> = {}) => complete({ variables: { input: { task, returns } } }),
    decline: (task: string, reason?: string) => decline({ variables: { input: { task, reason: reason || null } } }),
  };
};
