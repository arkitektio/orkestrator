import { GraphQLListSearchField } from "@/core/forms/GraphQLListSearchField";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Switch } from "@/core/ui/switch";
import { cn } from "@/core/util/utils";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useGetSetupsQuery, useSetupOptionsLazyQuery } from "../../api/graphql";
import { Panel } from "../knowledge/parts";
import { minutesText } from "../schedule/scheduleTime";
import { durationOf, type ProtocolValues } from "./protocolForm";

/**
 * What a plan of the protocol books: how long it takes, and whether it runs
 * on a setup, which (named setups, or any of some categories; neither, any
 * setup). The plan form offers the setups this admits.
 */
export const BookingPanel = () => {
  const form = useFormContext<ProtocolValues>();
  const runsOnSetup = useWatch({ control: form.control, name: "runsOnSetup" });
  const typed = useWatch({ control: form.control, name: "durationMinutes" });
  const categories = useWatch({ control: form.control, name: "setupCategories" }) ?? [];
  const [searchSetups] = useSetupOptionsLazyQuery();
  const { data } = useGetSetupsQuery({ variables: { pagination: { limit: 500 } }, skip: !runsOnSetup });
  const known = useMemo(
    () => [...new Set([...(data?.setups ?? []).map((setup) => setup.category).filter((category): category is string => !!category), ...categories])].sort(),
    [data, categories],
  );
  const [adding, setAdding] = useState("");
  const minutes = durationOf(typed ?? "");
  const toggle = (category: string) =>
    form.setValue(
      "setupCategories",
      categories.some((had) => had.toLowerCase() === category.toLowerCase()) ? categories.filter((had) => had.toLowerCase() !== category.toLowerCase()) : [...categories, category],
      { shouldDirty: true },
    );
  const add = () => {
    const category = adding.trim();
    if (category && !categories.some((had) => had.toLowerCase() === category.toLowerCase())) toggle(category);
    setAdding("");
  };

  return (
    <Panel title="Booking">
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="protocol-duration">Takes</Label>
          <div className="flex items-center gap-2">
            <Input id="protocol-duration" type="number" min={0} step={5} className="h-8 w-24" placeholder="90" {...form.register("durationMinutes")} />
            <span className="text-sm text-muted-foreground">minutes{minutes != null && minutes >= 60 ? ` · ${minutesText(minutes)}` : ""}</span>
          </div>
          <p className="text-xs text-muted-foreground">What a plan of it books when it says no end.</p>
        </div>
        <label className="flex items-center justify-between gap-3">
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">Runs on a setup</span>
            <span className="text-xs text-muted-foreground">A plan of it books one, such as a vibratome or a confocal.</span>
          </span>
          <Switch checked={!!runsOnSetup} onCheckedChange={(next) => form.setValue("runsOnSetup", next, { shouldDirty: true })} />
        </label>
        {runsOnSetup && (
          <>
            <GraphQLListSearchField name="setups" label="These setups" searchQuery={searchSetups} />
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Or any setup of</span>
              {known.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {known.map((category) => {
                    const on = categories.some((had) => had.toLowerCase() === category.toLowerCase());
                    return (
                      <Button
                        key={category}
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-pressed={on}
                        className={cn("h-6 rounded-full px-2 text-xs", on && "border-primary bg-primary/10 text-primary")}
                        onClick={() => toggle(category)}
                      >
                        {category}
                      </Button>
                    );
                  })}
                </div>
              )}
              <div className="flex items-center gap-1">
                <Input
                  className="h-7 text-xs"
                  placeholder="Another category"
                  value={adding}
                  onChange={(event) => setAdding(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      add();
                    }
                  }}
                />
                <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Add category" disabled={!adding.trim()} onClick={add}>
                  <Plus className="size-3.5" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Any one of the setups, or a setup of one of the categories. Neither: any setup.</p>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
};
