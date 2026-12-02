import type { ApolloClient } from "@apollo/client";
import {
  AgentsForProtocolDocument,
  AgentsForProtocolQuery,
  AgentsForProtocolQueryVariables,
  BlokNamesStartingWithDocument,
  BlokNamesStartingWithQuery,
  BlokNamesStartingWithQueryVariables,
  ComponentContext,
  CreateBlokDocument,
  CreateBlokMutation,
  CreateBlokMutationVariables,
  MaterializeBlokDocument,
  MaterializeBlokMutation,
  MaterializeBlokMutationVariables,
} from "../api/graphql";
import { scaffoldAgentsBlok } from "./agentBlokScaffold";

/**
 * A blok of your own made from agents' states and actions (one part per
 * agent, in the order given), installed on them so the editor shows it live.
 * Returns where to open it: the installed blok's editor, or its source's when
 * installing failed (`unbound` then says why; the blok exists either way).
 */
export const createBlokFromAgents = async (
  client: ApolloClient<unknown>,
  agentIds: string[],
): Promise<{ path: string; name: string; unbound?: unknown }> => {
  const ids = [...new Set(agentIds)];
  if (ids.length === 0) throw new Error("No agent selected");

  const { data: read } = await client.query<AgentsForProtocolQuery, AgentsForProtocolQueryVariables>({
    query: AgentsForProtocolDocument,
    variables: { ids },
    fetchPolicy: "network-only",
  });
  // In the order they were given: the blok's parts follow it.
  const byId = new Map(read.agents.map((agent) => [agent.id, agent]));
  const agents = ids.map((id) => byId.get(id));
  if (agents.some((agent) => !agent)) {
    throw new Error(ids.length > 1 ? "One of these agents could not be read" : "This agent could not be read");
  }
  const readAgents = agents.filter((agent): agent is NonNullable<typeof agent> => !!agent);
  // A blok created under a name in use would change that blok: the new one takes a free
  // name, so only the names it could collide with are asked for.
  const { data: existing } = await client.query<BlokNamesStartingWithQuery, BlokNamesStartingWithQueryVariables>({
    query: BlokNamesStartingWithDocument,
    variables: { prefix: scaffoldAgentsBlok(readAgents).name },
    fetchPolicy: "network-only",
  });
  const scaffold = scaffoldAgentsBlok(
    readAgents,
    existing.bloks.map((blok) => blok.name),
  );
  const created = await client.mutate<CreateBlokMutation, CreateBlokMutationVariables>({
    mutation: CreateBlokDocument,
    variables: {
      input: {
        name: scaffold.name,
        description: scaffold.description,
        context: ComponentContext.Panel,
        source: scaffold.source,
        vocab: 2,
        demo: scaffold.demo,
        dependencies: scaffold.dependencies,
      },
    },
    refetchQueries: ["ListBloks"],
  });
  const blok = created.data?.createBlok;
  if (!blok) throw new Error("Rekuest did not create the blok");

  try {
    const result = await client.mutate<MaterializeBlokMutation, MaterializeBlokMutationVariables>({
      mutation: MaterializeBlokDocument,
      variables: {
        input: { blok: blok.id, agentMappings: scaffold.bindings.map(({ key, agent }) => ({ key, agent })) },
      },
      refetchQueries: ["GetBlok", "ListMaterializedBloks", "AgentBloks"],
    });
    const materialized = result.data?.materializeBlok.id;
    if (materialized) return { path: `/rekuest/materialized_bloks/${materialized}/edit`, name: blok.name };
  } catch (error) {
    return { path: `/rekuest/bloks/${blok.id}/edit`, name: blok.name, unbound: error };
  }
  return { path: `/rekuest/bloks/${blok.id}/edit`, name: blok.name };
};
