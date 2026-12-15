import { AgentKind } from "@/rekuest/api/graphql";

/** A Person or App filter's pinned choice: every agent on that side. Any other value is one agent's id. */
export const ALL = "all";
/** What "All apps" covers: apps people run, and server agents. */
const APP_KINDS = [AgentKind.Websocket, AgentKind.Webhook];

type CalendarFilter = { agents?: string[]; agentKinds?: AgentKind[] };

/**
 * The calendar queries for a Person and an App filter. A task has one agent, so the two
 * add up rather than narrow each other (the server ANDs `agents` and `agentKinds`): with
 * neither set, everything; with one, only that side; with both, the person's and the app's.
 */
export const scheduleFilters = (person: string | null, app: string | null): CalendarFilter[] => {
  const side = (value: string | null, kinds: AgentKind[]): CalendarFilter | null =>
    value === ALL ? { agentKinds: kinds } : value ? { agents: [value] } : null;
  const parts = [side(person, [AgentKind.Human]), side(app, APP_KINDS)].filter((part): part is CalendarFilter => part != null);
  if (parts.length === 0) return [{}];
  // Two single agents fit one query.
  if (parts.length === 2 && parts.every((part) => part.agents)) return [{ agents: parts.flatMap((part) => part.agents!) }];
  return parts;
};
