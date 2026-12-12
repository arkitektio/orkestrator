import { useCallback } from "react";
import { EventCategory, useGetEventsLazyQuery } from "../../api/graphql";
import { dayLabel } from "./entityFacts";
import { eventName } from "./Measurements";

const DAY = 86_400_000;

/** Search current measurements; with `near`, those that started within a day of it. */
export const useMeasurementPicker = (near?: string | null) => {
  const [searchMeasurements] = useGetEventsLazyQuery();
  return useCallback(
    async ({ search, values }: { search?: string; values?: (string | number)[] }) => {
      const at = near ? new Date(near).getTime() : undefined;
      const window = values || at === undefined ? {} : { after: new Date(at - DAY).toISOString(), before: new Date(at + DAY).toISOString() };
      const { data, error } = await searchMeasurements({
        variables: {
          filters: values ? { ids: values.map(String) } : { search, category: [EventCategory.Measurement], ...window },
          pagination: { limit: 10 },
        },
      });
      if (error) throw error;
      return (data?.events ?? []).map((m) => ({ value: m.id, label: `${eventName(m)} · ${dayLabel(m.start)}` }));
    },
    [searchMeasurements, near],
  );
};
