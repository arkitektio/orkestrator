import { useEffect, useMemo, useState } from "react";
import {
  GetLookupArrayDocument,
  useGetDatasetRecordingQuery,
  useGetTableRecordingQuery,
  type GetLookupArrayQuery,
  type GetLookupArrayQueryVariables,
} from "@/mikro/api/graphql";
import { useMikro } from "@/mikro/api/funcs";
import { useAttributeServiceOrNull } from "../attributes/AttributeServiceProvider";
import type { AxisCoords } from "../coords/axisPath";
import {
  recordingAt,
  lookupKey,
  type RecordedLike,
  type HeldNumbers,
  type PositionReading,
} from "./recordingAt";
import { tableRecorded } from "./tableRecorded";

/** How a dataset was recorded, fetched once, with why it is not there when the fetch failed. */
export const useDatasetRecordingState = (datasetId: string): { recorded: RecordedLike | null; error?: Error } => {
  const { data, error } = useGetDatasetRecordingQuery({
    variables: { id: datasetId },
    fetchPolicy: "cache-first",
  });
  const dataset = data?.arrayDataset;
  return { recorded: dataset?.recordedWith || dataset?.recording ? dataset : null, error };
};

/** How a dataset was recorded. Null while loading, and when nobody said. */
export const useDatasetRecording = (datasetId: string): RecordedLike | null =>
  useDatasetRecordingState(datasetId).recorded;

/** How a table was recorded, fetched once: null like {@link useDatasetRecording}'s. */
export const useTableRecording = (tableId: string): { recorded: RecordedLike | null; loading: boolean; error?: Error } => {
  const { data, loading, error } = useGetTableRecordingQuery({ variables: { id: tableId }, fetchPolicy: "cache-first" });
  const table = data?.tableDataset;
  return { recorded: useMemo(() => (table ? tableRecorded(table) : null), [table]), loading, error };
};

/**
 * What a dataset's recording says at each of these positions, a reading per read
 * that made one, worked out here. Only a number held in an array of its own is
 * read, one element of it, the way an attribute plan samples an array; its
 * reading says so until it has landed.
 */
export const useRecordingAt = (
  dataset: RecordedLike | null,
  positions: readonly AxisCoords[],
): PositionReading[][] => {
  const client = useMikro();
  const service = useAttributeServiceOrNull();
  const [held, setHeld] = useState<HeldNumbers>(new Map());
  const readings = useMemo(
    () => (dataset ? positions.map((position) => recordingAt(dataset, position, held)) : []),
    [dataset, positions, held],
  );

  useEffect(() => {
    if (!service) return;
    const wanted = new Map(
      readings.flat().flatMap((reading) => reading.pending).map((lookup) => [lookupKey(lookup), lookup]),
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
          console.warn("[recording] could not read a value out of its array", error);
          return [key, "failed"];
        }
      }),
      // Kept even when the probe has moved on: the numbers are of fixed places.
    ).then((read) => setHeld((previous) => new Map([...previous, ...read])));
  }, [client, service, readings]);

  return readings;
};
