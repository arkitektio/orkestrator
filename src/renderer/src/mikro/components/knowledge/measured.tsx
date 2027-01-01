import { DateTimeRangePicker } from "@/core/ui/date-time-range-picker";
import { FilterPicker } from "@/core/ui/filter-bar";
import { parseAsIsoDateTime, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { Ruler } from "lucide-react";
import { useMemo } from "react";
import type { EntityFilter } from "../../api/graphql";
import { type ExtraFilters, useUrlPick } from "./filters";

export type MeasuredFilter = Pick<EntityFilter, "measured" | "measuredAfter" | "measuredBefore">;

/** Whether, and when, things were measured (themselves or a part of them), held in the URL, with its two pills. */
export const useMeasured = () => {
  const measured = useUrlPick("measured");
  const [after, setAfter] = useQueryState("measuredAfter", parseAsIsoDateTime);
  const [before, setBefore] = useQueryState("measuredBefore", parseAsIsoDateTime);
  const never = measured.value === "no";
  // By value: the URL parser hands out a fresh Date.
  const from = never ? undefined : after?.toISOString();
  const to = never ? undefined : before?.toISOString();
  const filter = useMemo(
    (): MeasuredFilter => ({
      ...(measured.value === "yes" ? { measured: true } : never ? { measured: false } : {}),
      ...(from ? { measuredAfter: from } : {}),
      ...(to ? { measuredBefore: to } : {}),
    }),
    [measured.value, never, from, to],
  );
  const extra: ExtraFilters = {
    active: measured.active || !!after || !!before,
    clear: () => {
      measured.clear();
      setAfter(null);
      setBefore(null);
    },
  };
  const pills = (
    <>
      <FilterPicker
        icon={Ruler}
        label="Measured"
        value={measured.value}
        onChange={measured.set}
        defaultLabel="Measured or not"
        options={[
          { value: "yes", label: "Measured" },
          { value: "no", label: "Never measured" },
        ]}
      />
      {!never && (
        <DateTimeRangePicker
          align="start"
          about="Measured"
          initialDateFrom={after || undefined}
          initialDateTo={before || undefined}
          onUpdate={({ range }) => {
            setAfter(range.from || null);
            setBefore(range.to || null);
          }}
        />
      )}
    </>
  );
  return { filter, extra, pills };
};

/** The same of kinds: those with something measured then. */
export const kindsMeasured = ({ measured, ...window }: MeasuredFilter) => ({
  ...(measured === undefined ? {} : { measured }),
  ...(Object.keys(window).length > 0 ? { having: window } : {}),
});
