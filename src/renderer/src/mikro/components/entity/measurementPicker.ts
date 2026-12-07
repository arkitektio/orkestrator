import { useCallback } from "react";
import { useGetMeasurementEventsLazyQuery } from "../../api/graphql";
import { dayLabel } from "./entityFacts";
import { measurementName } from "./Measurements";

const DAY = 86_400_000;

/** Search current measurements; with `near`, those that started within a day of it. */
export const useMeasurementPicker = (near?: string | null) => {
  const [searchMeasurements] = useGetMeasurementEventsLazyQuery();
  return useCallback(
    async ({ search, values }: { search?: string; values?: (string | number)[] }) => {
      const at = near ? new Date(near).getTime() : undefined;
      const window = values || at === undefined ? {} : { after: new Date(at - DAY).toISOString(), before: new Date(at + DAY).toISOString() };
      const { data, error } = await searchMeasurements({
        variables: {
          filters: values ? { ids: values.map(String) } : { search, current: true, ...window },
          pagination: { limit: 10 },
        },
      });
      if (error) throw error;
      return (data?.measurementEvents ?? []).map((m) => ({ value: m.id, label: `${measurementName(m)} · ${dayLabel(m.start)}` }));
    },
    [searchMeasurements, near],
  );
};
