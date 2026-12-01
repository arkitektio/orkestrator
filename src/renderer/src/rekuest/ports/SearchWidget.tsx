import { portDescription, portLabel } from "@arkitektio/bsx/ports/engine/portPresentation";
import { Name } from "@/core/ui/name";
import { Badge } from "@/core/ui/badge";
import { type SearchAssignWidgetFragment } from "@arkitektio/bsx/ports/rekuest";
import useWidgetDependencies from "@arkitektio/bsx/ports/engine/useWidgetDependencies";
import { useWidgetRegistry } from "@arkitektio/bsx/ports/engine/WidgetsContext";
import { type InputWidgetProps } from "@arkitektio/bsx/ports/engine/types";
import { pathToName } from "@arkitektio/bsx/ports/engine/utils";

import { CheckIcon } from "lucide-react";

import { type FieldProps } from "@arkitektio/bsx/ports/forms/types";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/core/ui/command";
import {
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/core/ui/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/core/ui/popover";
import { cn, notEmpty } from "@/core/util/utils";
import { portRequires, queryDeclaresFits, queryDeclaresRequires, queryVariables } from "@arkitektio/bsx/ports/engine/constraints";
import { usePortFits } from "@arkitektio/bsx/ports/engine/PortFitsContext";
import { AlertCircle, ChevronsUpDown, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { useDebouncedCallback } from "@/core/util/hooks/useDebouncedCallback";
import { useLatestRef } from "@/core/util/hooks/useLatestRef";


/**
 * A search port's picker, as bsx draws it (`SearchAssignWidget`), and what the
 * options of a search query carry beyond a label: the `description` muted
 * beside it, a `group` heading, and `colors` -- a dot per entry, e.g. each
 * channel's default colour on a lens (`ArrayLens.displayColors`). Registered
 * over bsx's in `app/shadCnWidgetRegistry.tsx`: components are this app's,
 * bsx keeps the grammar.
 */
export type Option = {
  label: string;
  value: string;
  description?: string | null;
  group?: string | null;
  /** RGBA 0..255 per dot; null entries draw none. */
  colors?: readonly (readonly number[] | null)[] | null;
};

/** The option's colours as small dots; nothing when it has none. */
export const ColorDots = ({ colors }: { colors?: Option["colors"] }) => {
  const shown = (colors ?? []).filter(notEmpty);
  if (shown.length === 0) return null;
  return (
    <span className="mr-2 flex shrink-0 flex-row items-center gap-0.5" aria-hidden>
      {shown.map((rgba, index) => (
        <span
          key={index}
          className="h-2 w-2 rounded-full ring-1 ring-border"
          style={{
            backgroundColor: `rgba(${rgba[0] ?? 0}, ${rgba[1] ?? 0}, ${rgba[2] ?? 0}, ${(rgba[3] ?? 255) / 255})`,
          }}
        />
      ))}
    </span>
  );
};

/** Options under their group, groups in order of first appearance; ungrouped ones under "Options". */
const byGroup = (options: Option[]): [string, Option[]][] => {
  const groups = new Map<string, Option[]>();
  for (const option of options) {
    const heading = option.group || "Options";
    const members = groups.get(heading);
    if (members) members.push(option);
    else groups.set(heading, [option]);
  }
  return [...groups.entries()];
};

export const ButtonLabel = (props: {
  search: SearchFunction;
  value: { object: string; __identifier: string };
}) => {
  const [option, setOption] = useState<Option | null | undefined>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // `search` is rebuilt whenever a dependency value changes; the label only
  // needs re-resolving when the selected object changes.
  const searchRef = useLatestRef(props.search);
  const selected = props.value.object;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    searchRef
      .current({ values: [selected] })
      .then((res) => {
        if (cancelled) return;
        if (res.length === 0) {
          setOption(null);
          setError("No option found for value");
          return;
        }
        setOption(res[0] || null);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, searchRef]);

  return (
    <div className="flex min-w-0 flex-1 flex-row items-center gap-1.5 text-left">
      {loading && !option && !error && (
        <span className="h-3 w-24 animate-pulse rounded-full bg-muted-foreground/20" />
      )}
      <ColorDots colors={option?.colors} />
      {option?.label && <Name title={option.label}>{option.label}</Name>}
      {error && (
        <span className="flex items-center gap-1 text-xs text-destructive shrink-0">
          <AlertCircle className="h-3 w-3 shrink-0" />
          {error}
        </span>
      )}
    </div>
  );
};

export type SearchOptions = {
  search?: string;
  values?: (string | number)[];
  limit?: number;
  offset?: number;
};

export type SearchFunction = (
  searching: SearchOptions,
) => Promise<(Option | null | undefined)[]>;

export const PAGE_SIZE = 25;

/** A query opts into pagination by declaring optional $limit / $offset Int variables. */
export const queryDeclaresPagination = (query: string): boolean => {
  const variableNames = queryVariables(query);
  return variableNames.includes("limit") && variableNames.includes("offset");
};

export type SearchFieldProps = {
  name: string;
  label?: string;
  description?: string;
  placeholder?: string;
  commandPlaceholder?: string;
  createComponent?: React.ReactNode;
  noOptionFoundPlaceholder?: string;
  search: SearchFunction;
} & FieldProps;


export const SearchWidget = (
  props: InputWidgetProps<SearchAssignWidgetFragment>,
) => {
  const { registry } = useWidgetRegistry();

  const thequery = props?.widget?.query || "";
  const wardKey = props.widget?.ward;

  // getWard falls back to a throwing fakeWard for unknown keys, so resolving
  // with an empty key is safe — the !wardKey check below renders the error
  // instead. Hooks must all run before any early return.
  const theward = useMemo(
    () => registry.getWard(wardKey ?? ""),
    [registry, wardKey],
  );

  const { values, met } = useWidgetDependencies({
    widget: props.widget,
    path: props.path,
  });

  // The port's own constraints, for a query that asks for them: the service
  // then offers only what this port accepts. Keyed by content, since the port
  // object's identity is not stable across renders of every form.
  const requiresKey = queryDeclaresRequires(thequery)
    ? JSON.stringify(portRequires(props.port))
    : undefined;
  const portFits = usePortFits(props.port?.key ?? undefined);
  const fitsKey = queryDeclaresFits(thequery) && portFits.length > 0 ? JSON.stringify(portFits) : undefined;

  const search = useCallback(
    async (searching: SearchOptions) => {
      if (!theward.search) throw new Error("Ward does not support search");
      if (!met) throw new Error("Dependencies not met");

      const options = await theward.search({
        query: thequery,
        variables: {
          ...searching,
          ...(requiresKey !== undefined ? { requires: JSON.parse(requiresKey) } : {}),
          ...(fitsKey !== undefined ? { fits: JSON.parse(fitsKey) } : {}),
          ...values,
        },
      });

      return options;
    },
    [theward, thequery, values, met, requiresKey, fitsKey],
  );

  const form = useFormContext();

  const paginated = useMemo(() => queryDeclaresPagination(thequery), [thequery]);

  const [options, setOptions] = useState<Option[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");

  // Pagination bookkeeping lives in refs so a stale closure can never
  // append a page that belongs to a previous search term.
  const requestRef = useRef(0);
  const offsetRef = useRef(0);
  const lastSearchRef = useRef<string | undefined>(undefined);

  const fetchOptions = useCallback(
    (searchTerm: string | undefined, offset: number) => {
      const requestId = ++requestRef.current;
      if (offset === 0) lastSearchRef.current = searchTerm;

      const variables: SearchOptions = paginated
        ? { limit: PAGE_SIZE, offset }
        : {};
      if (searchTerm !== undefined) variables.search = searchTerm;

      search(variables)
        .then((res) => {
          if (requestRef.current !== requestId) return;
          const page = res || [];
          offsetRef.current = offset + page.length;
          const cleaned = page.filter(notEmpty);
          setOptions((prev) => (offset > 0 ? [...prev, ...cleaned] : cleaned));
          setHasMore(paginated && page.length === PAGE_SIZE);
          setError(null);
        })
        .catch((err) => {
          if (requestRef.current !== requestId) return;
          setError(err.message || "Error");
          if (offset === 0) setOptions([]);
          setHasMore(false);
        })
        .finally(() => {
          if (requestRef.current === requestId) setLoadingMore(false);
        });
    },
    [search, paginated],
  );

  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    fetchOptions(lastSearchRef.current, offsetRef.current);
  }, [hasMore, loadingMore, fetchOptions]);

  // One request after the user pauses, not one per keystroke.
  const query = useDebouncedCallback((string: string) => {
    fetchOptions(string, 0);
  });

  useEffect(() => {
    fetchOptions(undefined, 0);
  }, [fetchOptions]);

  const listRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!open || !hasMore || !sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { root: listRef.current, rootMargin: "0px 0px 64px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, hasMore, loadMore]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const input = inputRef.current;
      if (input) {
        if (e.key === "Delete" || e.key === "Backspace") {
          if (input.value === "") {
            form.setValue(pathToName(props.path), undefined, {
              shouldValidate: true,
            });
          }
        }
        if (e.key === "Escape") {
          input.blur();
        }
      }
    },
    [form, props.path],
  );

  if (!wardKey) {
    return (
      <div className="flex items-center gap-2 rounded border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        Configuration error: no data source configured for this field.
      </div>
    );
  }

  if (!met) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 rounded border border-border px-3 py-2 text-xs text-muted-foreground">
        <span>Waiting for:</span>
        {props.widget?.dependencies?.map((d, i) => (
          <Badge key={i} variant="outline" className="text-[10px]">{d}</Badge>
        ))}
      </div>
    );
  }

  return (
    <FormField
      control={form.control}
      name={pathToName(props.path)}
      render={({ field }) => (
        <>
          <FormItem className="flex flex-col">
            <FormLabel>{portLabel(props.port)}</FormLabel>
            <Command
              shouldFilter={false}
              className="overflow-visible bg-transparent"
            >
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="group flex h-10 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {field.value != undefined && field.value != null ? (
                      <ButtonLabel search={search} value={field.value} />
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        Search…
                      </span>
                    )}
                    {field.value != undefined && field.value != null ? (
                      <X
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setInputValue("");
                          form.setValue(pathToName(props.path), undefined, {
                            shouldValidate: true,
                          });
                          field.onChange(undefined);
                        }}
                      />
                    ) : (
                      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  side="bottom"
                  align="start"
                  className="w-[var(--radix-popover-trigger-width)] p-0"
                >
                  <CommandInput
                    onKeyDown={handleKeyDown}
                    placeholder="Search a different model…"
                    onValueChange={(e) => {
                      setInputValue(e);
                      query(e);
                    }}
                    value={inputValue}
                  />
                  <CommandList slot="list" className="w-full max-h-none overflow-visible">
                    <div
                      ref={listRef}
                      className="max-h-72 overflow-y-auto rounded-md outline-none"
                    >
                      <CommandEmpty>No options found.</CommandEmpty>
                      {error && (
                        <div className="flex items-center gap-2 px-3 py-2 text-xs text-destructive border-b border-destructive/20 bg-destructive/5">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {error}
                        </div>
                      )}
                      {byGroup(options).map(([heading, members]) => (
                        <CommandGroup heading={heading} key={heading}>
                          {members.map((option, index) => (
                            <CommandItem
                              value={option.value}
                              key={index}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onSelect={() => {
                                if (field.value !== option.value) {
                                  form.setValue(pathToName(props.path), { object: option.value, __identifier: props.port.identifier }, {
                                    shouldValidate: true,
                                  });
                                  setInputValue("");
                                } else {
                                  form.setValue(pathToName(props.path), null, {
                                    shouldValidate: true,
                                  });
                                  setInputValue("");
                                }
                                setOpen(false);
                              }}
                            >
                              <ColorDots colors={option.colors} />
                              <Name title={option.label}>{option.label}</Name>
                              {option.description && (
                                <span className="ml-2 min-w-0 truncate text-xs text-muted-foreground">
                                  {option.description}
                                </span>
                              )}
                              <CheckIcon
                                className={cn(
                                  "ml-auto h-4 w-4",
                                  option.value === field.value
                                    ? "opacity-100"
                                    : "opacity-0",
                                )}
                              />
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      ))}
                      {hasMore && (
                        <div
                          ref={sentinelRef}
                          className="flex items-center justify-center py-2 text-xs text-muted-foreground"
                        >
                          {loadingMore ? "Loading more…" : ""}
                        </div>
                      )}
                    </div>
                  </CommandList>
                </PopoverContent>
              </Popover>
            </Command>
            {props.port.description && <FormDescription>{portDescription(props.port, props.widget)}</FormDescription>}
            <FormMessage />
          </FormItem>
        </>
      )}
    />
  );
};
