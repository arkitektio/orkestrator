import type { OptionSource } from "@/core/modules/host/options";
import {
  GetArrayDatasetsDocument,
  type GetArrayDatasetsQuery,
  type GetArrayDatasetsQueryVariables,
  GetEntitiesDocument,
  type GetEntitiesQuery,
  type GetEntitiesQueryVariables,
  GetProtocolsDocument,
  type GetProtocolsQuery,
  type GetProtocolsQueryVariables,
  GetSetupsDocument,
  type GetSetupsQuery,
  type GetSetupsQueryVariables,
  GetScenesDocument,
  type GetScenesQuery,
  type GetScenesQueryVariables,
  Ordering,
} from "./api/graphql";

const PAGE = { limit: 25 };

/** By id when the picker resolves what it already holds, by text otherwise. */
const filtersFor = ({ search, values }: { search?: string; values?: string[] }) =>
  values?.length ? { ids: values } : search ? { search } : undefined;

/**
 * Mikro's models as options for pickers elsewhere (an `optionSources` builtin).
 * `no-cache`: a picker is opened to find what was just made, and the list
 * fields merge pages by offset, which a search result is not.
 */
export const MIKRO_OPTION_SOURCES: OptionSource[] = [
  {
    identifier: "@mikro/arraydataset",
    service: "mikro",
    search: async (client, args) => {
      const { data } = await client.query<GetArrayDatasetsQuery, GetArrayDatasetsQueryVariables>({
        query: GetArrayDatasetsDocument,
        variables: {
          filters: filtersFor(args),
          pagination: PAGE,
          ordering: [{ createdAt: Ordering.Desc }],
        },
        fetchPolicy: "no-cache",
      });
      return (data?.arrayDatasets ?? []).map((dataset) => ({
        value: dataset.id,
        label: dataset.name || `Unnamed dataset (${dataset.id})`,
      }));
    },
  },
  {
    identifier: "@mikro/scene",
    service: "mikro",
    search: async (client, args) => {
      const { data } = await client.query<GetScenesQuery, GetScenesQueryVariables>({
        query: GetScenesDocument,
        variables: { filters: filtersFor(args), pagination: PAGE, ordering: [{ id: Ordering.Desc }] },
        fetchPolicy: "no-cache",
      });
      return (data?.scenes ?? []).map((scene) => ({
        value: scene.id,
        label: scene.name || `Unnamed scene (${scene.id})`,
      }));
    },
  },
  // What a planned protocol task names (rekuest's calendar): the protocol, who or what
  // takes part, and where. Entities come as mikro names them for this viewer (blinding).
  {
    identifier: "@mikro/protocol",
    service: "mikro",
    search: async (client, args) => {
      const { data } = await client.query<GetProtocolsQuery, GetProtocolsQueryVariables>({
        query: GetProtocolsDocument,
        variables: { filters: filtersFor(args), pagination: PAGE, ordering: [{ name: Ordering.Asc }] },
        fetchPolicy: "no-cache",
      });
      return (data?.protocols ?? []).map((protocol) => ({ value: protocol.id, label: protocol.name }));
    },
  },
  {
    identifier: "@mikro/setup",
    service: "mikro",
    search: async (client, args) => {
      const { data } = await client.query<GetSetupsQuery, GetSetupsQueryVariables>({
        query: GetSetupsDocument,
        variables: { filters: filtersFor(args), pagination: PAGE, ordering: [{ name: Ordering.Asc }] },
        fetchPolicy: "no-cache",
      });
      return (data?.setups ?? []).map((setup) => ({ value: setup.id, label: setup.name }));
    },
  },
  {
    identifier: "@mikro/entity",
    service: "mikro",
    search: async (client, args) => {
      const { data } = await client.query<GetEntitiesQuery, GetEntitiesQueryVariables>({
        query: GetEntitiesDocument,
        variables: { filters: filtersFor(args), pagination: PAGE, ordering: [{ createdAt: Ordering.Desc }] },
        fetchPolicy: "no-cache",
      });
      return (data?.entities ?? []).map((entity) => ({ value: entity.id, label: entity.name || `Entity ${entity.id}` }));
    },
  },
];
