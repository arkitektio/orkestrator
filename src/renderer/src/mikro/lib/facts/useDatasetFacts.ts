import { useEffect, useMemo, useState } from "react";
import {
  GetLookupArrayDocument,
  useGetDatasetFactsQuery,
  type GetLookupArrayQuery,
  type GetLookupArrayQueryVariables,
} from "@/mikro/api/graphql";
import { useMikro } from "@/mikro/api/funcs";
import { useAttributeServiceOrNull } from "../attributes/AttributeServiceProvider";
import type { AxisCoords } from "../coords/axisPath";
import {
  factsAt,
  lookupKey,
  type FactsLike,
  type HeldNumbers,
  type PositionReading,
} from "./factsAt";

/** A dataset's facts, fetched once. Null while loading, and when it states none. */
export const useDatasetFacts = (datasetId: string): FactsLike | null => {
  const { data } = useGetDatasetFactsQuery({
    variables: { id: datasetId },
    fetchPolicy: "cache-first",
  });
  const dataset = data?.arrayDataset;
  return dataset && dataset.facts.length > 0 ? dataset : null;
};

/**
 * What a dataset's facts say at each of these positions, worked out here. Only
 * a number held in an array of its own is read, one element of it, the way an
 * attribute plan samples an array; its reading says so until it has landed.
 */
export const useFactsAt = (
  dataset: FactsLike | null,
  positions: readonly AxisCoords[],
): PositionReading[] => {
  const client = useMikro();
  const service = useAttributeServiceOrNull();
  const [held, setHeld] = useState<HeldNumbers>(new Map());
  const readings = useMemo(
    () => (dataset ? positions.map((position) => factsAt(dataset, position, held)) : []),
    [dataset, positions, held],
  );

  useEffect(() => {
    if (!service) return;
    const wanted = new Map(
      readings.flatMap((reading) => reading.pending).map((lookup) => [lookupKey(lookup), lookup]),
    );
    if (wanted.size === 0) return;
    void Promise.all(
      [...wanted].map(async ([key, { dataset: id, at }]): Promise<[string, number | null | "failed"]> => {
        try {
          const { data } = await client.query<GetLookupArrayQuery, GetLookupArrayQueryVariables>({
            query: GetLookupArrayDocument,
            variables: { id },
          });
          const { axisNames, dataArrays } = data.arrayDataset;
          const full = dataArrays.find((array) => array.level === 0);
          if (!full) return [key, null];
          const value = await service.readElement(
            full.store,
            axisNames.map((axis) => at[axis]),
          );
          const number = value === null ? Number.NaN : Number(value);
          return [key, Number.isFinite(number) ? number : null];
        } catch (error) {
          console.warn("[facts] could not read a value out of its array", error);
          return [key, "failed"];
        }
      }),
      // Kept even when the probe has moved on: the numbers are of fixed places.
    ).then((read) => setHeld((previous) => new Map([...previous, ...read])));
  }, [client, service, readings]);

  return readings;
};
