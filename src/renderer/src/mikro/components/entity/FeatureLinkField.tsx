import { describeError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/core/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { useDebounce } from "@uidotdev/usehooks";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import { useFeatureOptionsLazyQuery } from "../../api/graphql";
import type { Place } from "./features";

type Option = { value: string; label: string; description?: string | null };

/**
 * One search for which feature of which thing a place links to: `soma of Neuron 7`. Opened
 * empty it lists the best first (linked here, linked lately, made around the acquisition).
 * What matches nothing can be a new thing (`onNewThing`) or, for curators (`onCreate`), a new feature.
 */
export const FeatureLinkField = ({
  name,
  place,
  id,
  onCreate,
  onNewThing,
}: {
  name: string;
  place: Place;
  id: string;
  onCreate?: (typed: string) => void;
  onNewThing?: (typed: string) => void;
}) => {
  const form = useFormContext();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const query = useDebounce(typed, 200);
  const [options, setOptions] = useState<Option[]>([]);
  const [chosen, setChosen] = useState<Option | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [search] = useFeatureOptionsLazyQuery({ fetchPolicy: "network-only" });

  useEffect(() => {
    if (!open) return;
    let current = true;
    setSearching(true);
    search({ variables: { identifier: place.identifier, id, search: query || undefined } })
      .then(({ data, error }) => {
        if (!current) return;
        if (error) throw error;
        setOptions(data?.options ?? []);
        setError(null);
      })
      .catch((e) => current && setError(describeError(e).message))
      .finally(() => current && setSearching(false));
    return () => {
      current = false;
    };
  }, [open, query, place.identifier, id, search]);

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex flex-col">
          <FormLabel>Feature</FormLabel>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button variant="outline" role="combobox" className={cn("min-w-0 justify-between", !field.value && "text-muted-foreground")}>
                  <span className="truncate">{chosen && chosen.value === field.value ? chosen.label : "Search a feature, or the thing it is of"}</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
              <Command shouldFilter={false}>
                <CommandInput placeholder="soma, Neuron 7, ais start…" value={typed} onValueChange={setTyped} />
                <CommandList>
                  {!searching && (
                    <CommandEmpty>{onCreate ? "No feature fits." : "No feature fits. A curator adds new ones on the kind's page."}</CommandEmpty>
                  )}
                  {error && <p className="px-3 py-2 text-xs text-destructive">{error}</p>}
                  <CommandGroup>
                    {options.map((option) => (
                      <CommandItem
                        key={option.value}
                        value={option.value}
                        onSelect={() => {
                          setChosen(option);
                          field.onChange(option.value);
                          setOpen(false);
                        }}
                      >
                        <span className="grid min-w-0">
                          <span className="truncate">{option.label}</span>
                          {option.description && <span className="truncate text-xs text-muted-foreground">{option.description}</span>}
                        </span>
                        <Check className={cn("ml-auto h-4 w-4", option.value === field.value ? "opacity-100" : "opacity-0")} />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  {typed.trim().length > 1 && (onNewThing || onCreate) && (
                    <CommandGroup>
                      {onNewThing && (
                        <CommandItem
                          value={`thing:${typed}`}
                          onSelect={() => {
                            setOpen(false);
                            onNewThing(typed.trim());
                          }}
                        >
                          <Plus className="mr-2 h-4 w-4" /> New thing “{typed.trim()}”
                        </CommandItem>
                      )}
                      {onCreate && (
                      <CommandItem
                        value={`create:${typed}`}
                        onSelect={() => {
                          setOpen(false);
                          onCreate(typed.trim());
                        }}
                      >
                        <Plus className="mr-2 h-4 w-4" /> New feature “{typed.trim()}”…
                      </CommandItem>
                      )}
                    </CommandGroup>
                  )}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {chosen?.description && field.value === chosen.value && <FormDescription>{chosen.description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
