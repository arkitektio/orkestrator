import {
  agentsOf,
  awaitsPick,
  levelBelow,
  namesAgents,
  pickHint,
  pickLimits,
  unmetDependencies,
  withArgName,
  withLevelBelow,
  withName,
  withPin,
  withSlotName,
  type DependencyBinding,
  type DependencyNode,
  type Names as PinnedNames,
  type ResolvedDependencyInput,
} from "@arkitektio/bsx/ports/dependencies/tree";
import type { ListDependencyFragment as PortDependency } from "@arkitektio/bsx/ports/rekuest";
import { DoItMyself } from "@/rekuest/human/DoItMyself";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/core/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useDebouncedCallback } from "@/core/util/hooks/useDebouncedCallback";
import { cn } from "@/core/util/utils";
import { AlertCircle, Box, ChevronRight, ChevronsUpDown, CircleSlash, Undo2, Unlink, Zap } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { AgentKind, type DependencyCandidateFragment, useAgentsForDependencyLazyQuery, useFittingActionsQuery, useLoosenedAgentsLazyQuery } from "../../api/graphql";

/**
 * The assign form's "Runs with": bsx's dependency picker, drawn by the app because what binds a
 * dependency is no longer only an app. A thing (a holder, a plate) or a person can be depended
 * on too, and each reads as what it is: an app with its presence and release, a thing with its
 * box and design, a person with their face. Same form values and tree helpers as bsx's
 * (`ports/dependencies/tree`), so the dry run and the pins work as before.
 */

/** A slot name the implementation uses of the bound agent. */
type UsedSlot = { name: string; family: boolean; demanded: boolean; extent?: number[] | null };

/** A dependency as the app reads it: bsx's, the design when a thing is depended on, and the slot names it uses. */
type Dependency = PortDependency & {
  thing?: { label?: string | null; extent?: number[] | null } | null;
  slots?: UsedSlot[] | null;
  actionDependencies?: { key: string; demand?: { key?: string | null; hash?: string | null } | null }[] | null;
  stateDependencies?: { key: string; demand?: { key?: string | null } | null }[] | null;
  locks?: string[] | null;
};

/** Whatever can bind a dependency: an agent of any kind. The dry run's agents carry less. */
type Candidate = {
  id: string;
  name?: string | null;
  connected: boolean;
  kind?: string | null;
  app?: { identifier: string } | null;
  release?: { version: string } | null;
  user?: { sub: string } | null;
  thing?: { id: string; label?: string | null } | null;
  slots?: { name: string; extent?: number[] | null }[] | null;
  implementations?: { action: { key: string; hash: string } }[] | null;
  states?: { key?: string | null; interface: string }[] | null;
  locks?: { key: string }[] | null;
};

type Found = DependencyCandidateFragment;

/** Whose dependency the id names: an implementation's, or a blok's. */
export type DependencyOwner = "implementation" | "blok";

/** How many it names on the closed line before it counts the rest. */
const SHOWN = 3;

const isThing = (agent: Candidate | null | undefined) => agent?.kind === AgentKind.Thing;
const isPerson = (agent: Candidate | null | undefined) => agent?.kind === AgentKind.Human;

const labelOf = (agent: Candidate | null | undefined, id: string): string =>
  agent?.name?.trim() || agent?.thing?.label || agent?.app?.identifier || id;

/** What it is, under its name: an app's release (and whether it is there), a thing's design, a person. */
const detailOf = (agent: Candidate): string => {
  if (isThing(agent)) return agent.thing?.label ? `thing · ${agent.thing.label}` : "thing";
  if (isPerson(agent)) return "person: does it by hand";
  const release = [agent.app?.identifier, agent.release?.version].filter(Boolean).join(" · ");
  return agent.connected ? release : `${release} · offline`;
};

/** In front of a name: an app's presence, a thing's box, a person's face. */
const Mark = ({ agent, size = "sm" }: { agent: Candidate | null | undefined; size?: "sm" | "md" }) => {
  if (isThing(agent)) return <Box aria-label="Thing" className={cn("shrink-0 text-muted-foreground", size === "md" ? "size-4" : "size-3.5")} />;
  if (isPerson(agent) && agent?.user?.sub)
    return <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="avatar" className={size === "md" ? "size-5" : "size-4"} />;
  return (
    <span
      aria-label={agent?.connected ? "Connected" : "Offline"}
      className={cn("size-2 shrink-0 rounded-full", agent?.connected ? "bg-green-500" : "bg-muted-foreground/40")}
    />
  );
};

type Shown = { id: string; agent?: Candidate | null };

/** Who or what, on one line: a mark and a name each, the rest counted. */
const Names = ({ agents, className }: { agents: Shown[]; className?: string }) => (
  <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
    {agents.slice(0, SHOWN).map(({ id, agent }) => (
      <span key={id} className="flex min-w-0 items-center gap-1.5">
        <Mark agent={agent} />
        <span className="truncate">{labelOf(agent, id)}</span>
      </span>
    ))}
    {agents.length > SHOWN && <span className="shrink-0 text-muted-foreground">+{agents.length - SHOWN}</span>}
  </span>
);

/** A design's box in centimetres, for the picker's hint. */
const boxOf = (extent: number[] | null | undefined): string | null =>
  extent && extent.length === 3 ? `${extent.map((side) => Math.round(side * 1000) / 10).join(" × ")} cm` : null;

/** What a thing dependency asks for, in words: its design's label and box. */
const designOf = (dependency: Dependency): string | null => {
  if (!dependency.thing) return null;
  return [dependency.thing.label ? `a ${dependency.thing.label}` : "a thing", boxOf(dependency.thing.extent)].filter(Boolean).join(", ");
};

/** What an empty list says. */
const emptyOf = (dependency: Dependency, loose: boolean): string => {
  if (dependency.thing) return "No thing of this design is registered.";
  if (loose) return "No app has actions that take and return the same.";
  return dependency.appFilter ? `No ${dependency.appFilter} is here.` : "Nothing provides this.";
};

/** The groups the list shows, in this order; one with nothing in it is left out. */
const GROUPS: { title: string; holds: (agent: Candidate) => boolean }[] = [
  { title: "Things", holds: isThing },
  { title: "Apps", holds: (agent) => !isThing(agent) && !isPerson(agent) },
  { title: "People", holds: isPerson },
];

type FieldProps = {
  dependency: Dependency;
  owner: DependencyOwner;
  pin: ResolvedDependencyInput | undefined;
  onPin: (pin: ResolvedDependencyInput | undefined) => void;
  node?: DependencyNode;
  error?: string;
};

/** One dependency on one line: its name, and the trigger naming what serves it. */
const DependencyField = ({ dependency, owner, pin, onPin, node, error: fieldError }: FieldProps) => {
  const [agents, setAgents] = useState<Found[]>([]);
  const [known, setKnown] = useState<Record<string, Candidate>>({});
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [loose, setLoose] = useState(false);
  const labelId = useId();
  // A late answer to an earlier search must not replace a newer one.
  const request = useRef(0);
  const [fetchAgents] = useAgentsForDependencyLazyQuery({ fetchPolicy: "network-only" });
  const [fetchLoosened] = useLoosenedAgentsLazyQuery({ fetchPolicy: "network-only" });
  const filter = owner === "blok" ? { blokDependency: dependency.id } : { dependency: dependency.id };
  const thingDependency = !!dependency.thing;
  // Its app and action names are the quick way there. Loosened, whoever takes and returns the
  // same is offered, and the names are mapped below. Things and bloks bind by more than ports.
  const loosens = owner === "implementation" && !thingDependency && !!dependency.id;

  const selected = useMemo(() => pin?.mappedAgents.map((mapped) => mapped.agent) ?? [], [pin]);
  const pinned = selected.length > 0;
  const automatic = !pinned && (pin?.autoResolve ?? false);
  const { max } = pickLimits(dependency);
  const single = max === 1;

  // A search's agents carry no names: they add to what is known, they do not replace it.
  const remember = (found: Candidate[]) =>
    setKnown((was) => ({ ...was, ...Object.fromEntries(found.map((agent) => [agent.id, { ...was[agent.id], ...agent }])) }));

  const load = (search: string, loosened = loose) => {
    if (!dependency.id) {
      setLoaded(true);
      return;
    }
    const mine = ++request.current;
    const asked: Promise<{ data?: { agents: Found[] }; error?: Error }> = loosened
      ? fetchLoosened({ variables: { mentions: search, dependency: dependency.id } })
      : fetchAgents({ variables: { search, ...filter } });
    asked
      .then(({ data, error }) => {
        if (request.current !== mine) return;
        if (!data) throw error ?? new Error("No answer");
        setAgents(data.agents);
        remember(data.agents);
        setFailed(false);
      })
      .catch(() => {
        if (request.current !== mine) return;
        setAgents([]);
        setFailed(true);
      })
      .finally(() => request.current === mine && setLoaded(true));
  };
  const searchSoon = useDebouncedCallback(load);
  const loosen = (next: boolean) => {
    setLoose(next);
    setTerm("");
    setLoaded(false);
    setAgents([]);
    load("", next);
  };

  // Asked when the list opens, not when the form mounts: most runs never open it.
  useEffect(() => {
    if (open) load(term);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dependency.id]);

  // What the dry run bound is known without asking.
  const bound = useMemo(() => {
    const found: Record<string, Candidate> = {};
    for (const binding of node?.mappedAgents ?? []) if (binding.agent) found[binding.agentId] = binding.agent;
    return found;
  }, [node]);

  // Read the picked ones nothing has told about yet.
  // The dry run's agents carry no slots, actions, states or locks: a dependency that names some reads them.
  const usesSlots = (dependency.slots?.length ?? 0) > 0;
  const usesNames = usesSlots || namesUsed(dependency).length > 0;
  const unknown = selected
    .filter((id) => (usesNames ? !known[id]?.implementations : !known[id] && !bound[id]))
    .join(",");
  useEffect(() => {
    if (!unknown) return;
    fetchAgents({ variables: { values: unknown.split(","), withNames: true } })
      .then(({ data }) => data && remember(data.agents))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unknown]);

  const pinAgents = (ids: string[]) => {
    // Nobody named: back to "whoever fits", where the dependency allows it.
    if (ids.length === 0) {
      onPin(dependency.autoResolvable ? { key: dependency.key, autoResolve: true, mappedAgents: [] } : undefined);
      return;
    }
    onPin({
      key: dependency.key,
      autoResolve: false,
      // One that stays keeps what is pinned below it.
      mappedAgents: ids.map((id) => pin?.mappedAgents.find((mapped) => mapped.agent === id) ?? { agent: id, key: dependency.key }),
    });
  };
  const toggle = (id: string) => {
    if (single) {
      pinAgents(selected.includes(id) ? [] : [id]);
      setOpen(false);
      return;
    }
    pinAgents(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  };

  const named: Shown[] = selected.map((id) => ({ id, agent: known[id] ?? bound[id] }));
  const resolved: Shown[] = pinned ? [] : (node?.mappedAgents ?? []).map((binding) => ({ id: binding.agentId, agent: binding.agent }));
  const complaint = fieldError || node?.unmet || undefined;
  const hint = [designOf(dependency), pickHint(dependency), [dependency.appFilter, dependency.versionFilter].filter(Boolean).join(" ") && `only ${[dependency.appFilter, dependency.versionFilter].filter(Boolean).join(" ")}`]
    .filter(Boolean)
    .join(" · ");
  const full = !single && selected.length >= max;
  const noun = thingDependency ? (single ? "a thing" : "things") : "who runs it";

  return (
    <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5">
      <div className="flex min-h-8 min-w-0 flex-col justify-center">
        <span id={labelId} className="flex min-w-0 items-baseline gap-1.5 text-sm">
          {thingDependency && <Box aria-hidden className="size-3.5 shrink-0 self-center text-muted-foreground" />}
          <span className="truncate font-medium">{dependency.key}</span>
          {dependency.optional && <span className="shrink-0 text-xs text-muted-foreground">optional</span>}
        </span>
        {dependency.description && (
          <span className="line-clamp-2 text-xs text-muted-foreground" title={dependency.description}>
            {dependency.description}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-labelledby={labelId}
              aria-invalid={complaint ? true : undefined}
              className={cn(
                "flex h-8 w-full items-center gap-2 rounded-md border border-input bg-transparent px-2.5 text-left text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                complaint && "border-destructive/60",
              )}
            >
              {pinned ? (
                <Names agents={named} className="flex-1" />
              ) : resolved.length > 0 ? (
                <>
                  <Zap aria-label="Chosen automatically" className="size-3.5 shrink-0 text-muted-foreground" />
                  <Names agents={resolved} className="flex-1" />
                </>
              ) : automatic ? (
                <>
                  <Zap className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="flex-1 truncate">Automatic</span>
                </>
              ) : (
                <span className="flex-1 truncate text-muted-foreground">{dependency.optional ? "None" : `Pick ${noun}…`}</span>
              )}
              <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="start" className="w-[max(var(--radix-popover-trigger-width),20rem)] p-0">
            <Command shouldFilter={false} className="bg-transparent">
              <CommandInput
                placeholder={thingDependency ? "Search things…" : loose ? "Search apps and their actions…" : "Search apps and people…"}
                value={term}
                onValueChange={(next) => {
                  setTerm(next);
                  searchSoon(next);
                }}
              />
              {loose ? (
                <div className="px-3.5 pt-2 text-[11px] text-muted-foreground">Any app whose actions take and return the same</div>
              ) : (
                hint && <div className="px-3.5 pt-2 text-[11px] text-muted-foreground">{hint}</div>
              )}
              <CommandList>
                {(dependency.autoResolvable || dependency.optional) && (
                  <>
                    <CommandGroup>
                      {dependency.autoResolvable && (
                        <CommandItem
                          value="__automatic"
                          data-checked={automatic}
                          onSelect={() => {
                            onPin({ key: dependency.key, autoResolve: true, mappedAgents: [] });
                            setOpen(false);
                          }}
                        >
                          <Zap className="text-muted-foreground" />
                          <span className="flex min-w-0 flex-col">
                            <span>Automatic</span>
                            <span className="text-[11px] text-muted-foreground">{thingDependency ? "Whichever fits when it runs" : "Whoever fits when it runs"}</span>
                          </span>
                        </CommandItem>
                      )}
                      {dependency.optional && (
                        <CommandItem
                          value="__none"
                          data-checked={!pinned && !automatic}
                          onSelect={() => {
                            onPin(undefined);
                            setOpen(false);
                          }}
                        >
                          <CircleSlash className="text-muted-foreground" />
                          <span>None</span>
                        </CommandItem>
                      )}
                    </CommandGroup>
                    <CommandSeparator />
                  </>
                )}
                {failed && (
                  <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-destructive">
                    <AlertCircle className="size-3.5 shrink-0" />
                    {thingDependency ? "The things could not be loaded." : "The apps and people could not be loaded."}
                  </div>
                )}
                {loaded && !failed && agents.length === 0 && (
                  <div className="px-3.5 py-4 text-center text-xs text-muted-foreground">
                    {term ? `Nothing matches “${term}”.` : emptyOf(dependency, loose)}
                  </div>
                )}
                {full && <div className="px-3.5 pt-2 text-[11px] text-muted-foreground">{max} picked, unpick one to change</div>}
                {GROUPS.map(({ title, holds }) => {
                  const rows = agents.filter(holds);
                  if (rows.length === 0) return null;
                  return (
                    <CommandGroup key={title} heading={title}>
                      {rows.map((agent) => {
                        const isSelected = selected.includes(agent.id);
                        return (
                          <CommandItem
                            key={agent.id}
                            value={agent.id}
                            data-checked={isSelected}
                            disabled={full && !isSelected}
                            onSelect={() => toggle(agent.id)}
                          >
                            <Mark agent={agent} size="md" />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate">{labelOf(agent, agent.id)}</span>
                              <span className="truncate text-[11px] text-muted-foreground">{detailOf(agent)}</span>
                            </span>
                            {/* An app's owner; a person's face is already in front. */}
                            {!isThing(agent) && !isPerson(agent) && agent.user?.sub && (
                              <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="avatar" className="size-5" />
                            )}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  );
                })}
                {loosens && loaded && (
                  <>
                    <CommandSeparator />
                    <CommandGroup>
                      <CommandItem value="__loosen" onSelect={() => loosen(!loose)}>
                        {loose ? <Undo2 className="text-muted-foreground" /> : <Unlink className="text-muted-foreground" />}
                        <span className="flex min-w-0 flex-col">
                          <span>{loose ? `Back to ${dependency.appFilter ?? "the names it asks for"}` : "Loosen: look in other apps"}</span>
                          {!loose && <span className="text-[11px] text-muted-foreground">Whoever can do the same under another name</span>}
                        </span>
                      </CommandItem>
                    </CommandGroup>
                  </>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {complaint && <p className="text-xs text-destructive">{complaint}</p>}
        {node && <DoItMyself node={node} onPin={onPin} />}
        {pin &&
          usesSlots &&
          pin.mappedAgents.map((mapped) => (
            <SlotNames
              key={mapped.agent}
              used={dependency.slots ?? []}
              agent={known[mapped.agent]}
              label={pin.mappedAgents.length > 1 ? labelOf(known[mapped.agent] ?? bound[mapped.agent], mapped.agent) : null}
              names={mapped.slots ?? []}
              onName={(name, slot) => onPin(withSlotName(pin, mapped.agent, name, slot))}
            />
          ))}
        {pin &&
          pin.mappedAgents.map((mapped) => (
            <OtherNames
              key={`names-${mapped.agent}`}
              dependency={loosens ? dependency.id : null}
              used={namesUsed(dependency)}
              agent={known[mapped.agent]}
              label={pin.mappedAgents.length > 1 ? labelOf(known[mapped.agent] ?? bound[mapped.agent], mapped.agent) : null}
              pinned={mapped}
              onName={(kind, name, to) => onPin(withName(pin, mapped.agent, kind, name, to))}
              onArg={(method, name, arg) => onPin(withArgName(pin, mapped.agent, method, name, arg))}
            />
          ))}
      </div>

      {node?.mappedAgents.map((binding) => (
        <LevelBelow
          key={binding.agentId}
          binding={binding}
          pins={pin?.mappedAgents.find((mapped) => mapped.agent === binding.agentId)?.dependencies ?? NO_PINS}
          onChange={(next) => onPin(withLevelBelow(pin, node, binding.agentId, next))}
        />
      ))}
    </div>
  );
};

const NO_PINS: ResolvedDependencyInput[] = [];

/** Whether a slot of this box takes one of that box: unmeasured takes anything. */
const takes = (slot: number[] | null | undefined, wanted: number[] | null | undefined): boolean =>
  !slot || !wanted || wanted.every((side, axis) => (slot[axis] ?? Infinity) >= side);

/** A slot's own name, or its family's (`rack[3]` is of `rack`). */
const familyOf = (name: string): string | null => (name.includes("[") ? name.slice(0, name.indexOf("[")) : null);

/**
 * Under a picked agent: each slot name the implementation uses, and which of the agent's slots it
 * means. The same name by default; one the agent lacks waits to be picked. Smaller slots than the
 * implementation needs are not offered.
 */
const SlotNames = ({
  used,
  agent,
  label,
  names,
  onName,
}: {
  used: UsedSlot[];
  agent: Candidate | undefined;
  label: string | null;
  names: { name: string; slot: string }[];
  onName: (name: string, slot: string | null) => void;
}) => {
  if (!agent?.slots) return null;
  const own = agent.slots;
  return (
    <div className="flex flex-col gap-1 pt-1">
      {label && <span className="text-[11px] text-muted-foreground">{label}</span>}
      {used.map((slot) => {
        const choices = slot.family
          ? [...new Set(own.map((s) => familyOf(s.name)).filter((f): f is string => !!f))]
          : own.filter((s) => !familyOf(s.name) && takes(s.extent, slot.extent)).map((s) => s.name);
        const mapped = names.find((named) => named.name === slot.name)?.slot;
        const value = mapped ?? (choices.includes(slot.name) ? slot.name : "");
        return (
          <div key={slot.name} className="flex min-w-0 items-center gap-2 text-xs">
            <span className="w-24 shrink-0 truncate font-mono" title={slot.demanded ? "Its protocol demands this slot" : "A place or route names this slot"}>
              {slot.name}
              {slot.family && "[…]"}
            </span>
            <span className="text-muted-foreground">is</span>
            <Select value={value} onValueChange={(next) => onName(slot.name, next)}>
              <SelectTrigger size="sm" className={cn("min-w-32", !value && "border-destructive/60")} aria-label={`The slot ${slot.name} means`}>
                <SelectValue placeholder={choices.length > 0 ? "Pick a slot" : "No slot fits"} />
              </SelectTrigger>
              <SelectContent>
                {choices.map((choice) => (
                  <SelectItem key={choice} value={choice}>
                    {choice}
                    {slot.family && "[…]"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
    </div>
  );
};

type NameKind = "actions" | "states" | "locks";

/** A method, state or lock the implementation calls the agent's by, and how it finds it unnamed. */
type UsedName = { kind: NameKind; name: string; key?: string | null; hash?: string | null };

const NOUN: Record<NameKind, string> = { actions: "action", states: "state", locks: "lock" };
const TO = { actions: "action", states: "state", locks: "lock" } as const;

const namesUsed = (dependency: Dependency): UsedName[] => [
  ...(dependency.actionDependencies ?? []).map((a) => ({
    kind: "actions" as const,
    name: a.key,
    key: a.demand?.key || a.key,
    hash: a.demand?.hash,
  })),
  ...(dependency.stateDependencies ?? []).map((s) => ({ kind: "states" as const, name: s.key, key: s.demand?.key || s.key })),
  ...(dependency.locks ?? []).map((name) => ({ kind: "locks" as const, name, key: name })),
];

/** What the agent offers of a kind, by the names a pin may give. */
const offered = (agent: Candidate, kind: NameKind): string[] => {
  const all =
    kind === "actions"
      ? (agent.implementations ?? []).map((i) => i.action.key)
      : kind === "states"
        ? (agent.states ?? []).flatMap((s) => [s.key, s.interface]).filter((k): k is string => !!k)
        : (agent.locks ?? []).map((l) => l.key).filter((k) => !k.startsWith("slot:"));
  return [...new Set(all)].sort();
};

/** Whether the agent has it as the implementation finds it unnamed. */
const hasIt = (agent: Candidate, used: UsedName): boolean =>
  used.kind === "actions" && used.hash
    ? (agent.implementations ?? []).some((i) => i.action.hash === used.hash)
    : offered(agent, used.kind).includes(used.key ?? used.name);

/** "`name` is …": one of the implementation's names, and which of the agent's it means. */
const NameRow = ({
  name,
  noun,
  title,
  choices,
  value,
  nested,
  onPick,
}: {
  name: string;
  noun: string;
  title: string;
  choices: string[];
  value: string;
  nested?: boolean;
  onPick: (to: string) => void;
}) => (
  <div className={cn("flex min-w-0 items-center gap-2 text-xs", nested && "pl-3")}>
    <span className={cn("shrink-0 truncate font-mono", nested ? "w-21 text-muted-foreground" : "w-24")} title={title}>
      {name}
    </span>
    <span className="text-muted-foreground">is</span>
    <Select value={value} onValueChange={onPick}>
      <SelectTrigger size="sm" className={cn("min-w-32", !value && "border-destructive/60")} aria-label={`The ${noun} ${name} means`}>
        <SelectValue placeholder={choices.length > 0 ? `Pick a${/^a/.test(noun) ? "n" : ""} ${noun}` : `No ${noun} fits`} />
      </SelectTrigger>
      <SelectContent>
        {choices.map((choice) => (
          <SelectItem key={choice} value={choice}>
            {choice}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

/**
 * Under a picked agent: each action, state or lock the implementation calls by a name the agent
 * lacks, and which of the agent's it means; below an action, the arguments it calls otherwise.
 * What the agent has by that name shows no row. Of its actions only those that take and return
 * what is demanded are offered, where the server can tell.
 */
const OtherNames = ({
  dependency,
  used,
  agent,
  label,
  pinned,
  onName,
  onArg,
}: {
  dependency: string | null;
  used: UsedName[];
  agent: Candidate | undefined;
  label: string | null;
  pinned: PinnedNames;
  onName: (kind: NameKind, name: string, to: string | null) => void;
  onArg: (method: string, name: string, arg: string | null) => void;
}) => {
  const { data } = useFittingActionsQuery({
    variables: { dependency: dependency ?? "", agent: agent?.id ?? "" },
    skip: !dependency || !agent?.implementations || !used.some((u) => u.kind === "actions"),
  });
  if (!agent?.implementations) return null;
  const fits = (u: UsedName) => (u.kind === "actions" ? data?.dependency.fitting.find((f) => f.name === u.name)?.actions : undefined);
  const given = (u: UsedName): string | undefined =>
    ((pinned[u.kind] ?? []) as Record<string, string>[]).find((named) => named.name === u.name)?.[TO[u.kind]];

  const rows = used.flatMap((u) => {
    const fitting = fits(u);
    const choices = fitting?.map((fit) => fit.action) ?? offered(agent, u.kind);
    const own = u.key ?? u.name;
    const to = given(u);
    const lacks = !hasIt(agent, u) || (!u.hash && !!fitting && !choices.includes(own));
    const args = (fitting?.find((fit) => fit.action === (to ?? own))?.args ?? []).flatMap((arg) => {
      const means = pinned.args?.find((named) => named.method === u.name && named.name === arg.name)?.arg;
      return means || !arg.args.includes(arg.name) ? [{ ...arg, means }] : [];
    });
    return to || lacks || args.length > 0 ? [{ u, to, choices, args, renamed: !!to || lacks }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 pt-1">
      {label && <span className="text-[11px] text-muted-foreground">{label}</span>}
      {rows.map(({ u, to, choices, args, renamed }) => (
        <div key={`${u.kind}-${u.name}`} className="flex flex-col gap-1">
          {renamed ? (
            <NameRow
              name={u.name}
              noun={NOUN[u.kind]}
              title={`The ${NOUN[u.kind]} the implementation calls ${u.name}`}
              choices={choices}
              value={to ?? ""}
              onPick={(next) => onName(u.kind, u.name, next)}
            />
          ) : (
            <span className="font-mono text-xs">{u.name}</span>
          )}
          {args.map((arg) => (
            <NameRow
              key={arg.name}
              nested
              name={arg.name}
              noun="argument"
              title={`What the implementation passes to ${u.name} as ${arg.name}. The value goes over as it is.`}
              choices={arg.args}
              value={arg.means ?? ""}
              onPick={(next) => onArg(u.name, arg.name, next)}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

/** What one bound agent needs itself: a line naming it, folded until something below wants a look. */
const LevelBelow = ({
  binding,
  pins,
  onChange,
}: {
  binding: DependencyBinding;
  pins: ResolvedDependencyInput[];
  onChange: (pins: ResolvedDependencyInput[]) => void;
}) => {
  const below = useMemo(() => levelBelow(binding), [binding]);
  const needsLook = namesAgents(pins) || unmetDependencies(below).length > 0;
  const [open, setOpen] = useState(needsLook);
  useEffect(() => {
    if (needsLook) setOpen(true);
  }, [needsLook]);
  if (below.length === 0) return null;
  return (
    <div className="col-span-2 flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="flex min-w-0 items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronRight className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")} />
        <span className="truncate">
          {labelOf(binding.agent, binding.agentId)} needs {below.map((inner) => inner.key).join(", ")}
        </span>
      </button>
      {open && (
        <div className="ml-1.5 border-l pl-3">
          <Level
            dependencies={below.map((inner) => (inner.dependency as Dependency | null | undefined) ?? undeclared(inner.key))}
            nodes={below}
            value={pins}
            onChange={onChange}
            owner="implementation"
          />
        </div>
      )}
    </div>
  );
};

/** A dependency a task still carries although its implementation no longer declares it. */
const undeclared = (key: string): Dependency => ({
  id: "",
  key,
  description: null,
  appFilter: null,
  versionFilter: null,
  autoResolvable: false,
  optional: false,
  minViableInstances: null,
  maxViableInstances: null,
  singular: false,
});

/** One level of the tree: its dependencies, each with the levels below what it binds. */
const Level = ({
  dependencies,
  nodes,
  value,
  onChange,
  owner,
  errors,
}: {
  dependencies: Dependency[];
  nodes?: DependencyNode[] | null;
  value: ResolvedDependencyInput[];
  onChange: (pins: ResolvedDependencyInput[]) => void;
  owner: DependencyOwner;
  errors?: Record<string, { message?: string }>;
}) => (
  <div className="flex flex-col gap-2.5">
    {dependencies.map((dependency) => (
      <DependencyField
        key={dependency.key}
        dependency={dependency}
        owner={owner}
        pin={value.find((pin) => pin.key === dependency.key)}
        onPin={(pin) => onChange(withPin(value, dependency.key, pin))}
        node={nodes?.find((node) => node.key === dependency.key)}
        error={errors?.[dependency.key]?.message}
      />
    ))}
  </div>
);

/** "2 apps, a thing" for the closed line: what it runs with, by kind, chosen automatically. */
const countsOf = (dependencies: Dependency[]): string => {
  const things = dependencies.filter((dependency) => dependency.thing).length;
  const others = dependencies.length - things;
  const parts = [
    things > 0 && (things === 1 ? "a thing" : `${things} things`),
    others > 0 && (others === 1 ? "one other" : `${others} others`),
  ].filter(Boolean);
  return `${parts.join(" and ")}, chosen automatically`;
};

export type DependencyPickerProps = {
  dependencies: Dependency[];
  owner?: DependencyOwner;
  /** The assign's dry run (`useDependencyTree`): without it only the root level shows. */
  tree?: DependencyNode[] | null;
};

/**
 * "Runs with": what a run reaches besides its own agent, apps, things and people. One line while
 * they resolve by themselves; open when something is pinned, unmet or waiting to be picked, or
 * when asked, and then it stays open. The pins live in the form's `dependencies`.
 */
export const DependencyPicker = ({ dependencies, owner = "implementation", tree }: DependencyPickerProps) => {
  const form = useFormContext();
  const watched = useWatch({ control: form.control, name: "dependencies" }) as ResolvedDependencyInput[] | undefined;
  const value = useMemo(() => watched ?? [], [watched]);

  // Auto-resolvable dependencies with no entry yet start as "automatic".
  useEffect(() => {
    const existing = (form.getValues("dependencies") as ResolvedDependencyInput[] | undefined) ?? [];
    const toSeed = dependencies.filter((dependency) => dependency.autoResolvable && !existing.some((entry) => entry.key === dependency.key));
    if (toSeed.length > 0) {
      form.setValue("dependencies", [...existing, ...toSeed.map((dependency) => ({ key: dependency.key, autoResolve: true, mappedAgents: [] }))], {
        shouldValidate: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const errors = form.formState.errors?.dependencies as Record<string, { message?: string }> | undefined;
  const unmet = useMemo(() => unmetDependencies(tree), [tree]);
  const waiting = dependencies.filter((dependency) => awaitsPick(dependency, value.find((pin) => pin.key === dependency.key)));
  const refused = dependencies.filter((dependency) => errors?.[dependency.key]?.message);
  const troubled = unmet.length > 0 || refused.length > 0;
  const needsLook = troubled || waiting.length > 0 || namesAgents(value);

  const [open, setOpen] = useState(needsLook);
  useEffect(() => {
    if (needsLook) setOpen(true);
  }, [needsLook]);

  if (dependencies.length === 0) return null;
  const reached = agentsOf(tree);
  return (
    <div className="flex flex-col gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen((was) => !was)} className="flex min-w-0 items-center gap-1.5 text-left text-sm">
        <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
        <span className="shrink-0 font-medium">Runs with</span>
        {!open &&
          (troubled ? (
            <span className="flex items-center gap-1 text-xs text-destructive">
              <AlertCircle className="size-3.5" />
              {Math.max(unmet.length, refused.length)} not met
            </span>
          ) : reached.length > 0 ? (
            <Names agents={reached} className="text-xs text-muted-foreground" />
          ) : (
            <span className="truncate text-xs text-muted-foreground">{countsOf(dependencies)}</span>
          ))}
      </button>
      {open && (
        <Level
          dependencies={dependencies}
          nodes={tree}
          value={value}
          onChange={(next) => form.setValue("dependencies", next, { shouldValidate: true })}
          owner={owner}
          errors={errors}
        />
      )}
    </div>
  );
};
