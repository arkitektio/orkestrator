import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { cn } from "@/core/util/utils";
import { useDebounce } from "@uidotdev/usehooks";
import { Check, Clock, CalendarClock, Plus, Wrench, X } from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import {
  type DetailSetupFragment,
  Ordering,
  type PartRefFragment,
  useCreateSetupMutation,
  useGetInstrumentsQuery,
  useGetPartsQuery,
  useGetSetupLazyQuery,
  useGetSetupQuery,
  useGetSetupsQuery,
  useSetInstrumentSetupMutation,
  useSetSetupPartsMutation,
} from "../../api/graphql";
import { elementsOf, instrumentTitle, kindLabel, OBJECTIVES, partMake, partNames } from "../../components/instrument/instrumentFacts";
import { partTitle } from "../../components/instrument/partFacts";
import { PartIcon } from "../../components/instrument/PartTile";
import { Quick, TimeChip } from "../../components/protocol/EventTimeLine";
import { thisMinute, timeLabel } from "../../components/protocol/eventTime";
import { isBackwards, type PartStay, setupPartsInput, staysOf, thereFirst, withParts } from "../../components/schedule/setupHardware";
import { HARDWARE_REFRESH } from "./refresh";

/** The most a search offers at once: more is for typing. */
const OFFERED = 8;
const NEWEST = [{ createdAt: Ordering.Desc }];
const BY_NAME = [{ name: Ordering.Asc }];

type Time = { since: string | null; until: string | null };
const dated = (at: string | null) => (at ? new Date(at) : undefined);

/** "There from always until still there": when a part was on a setup, each end a chip. */
const StayLine = ({ time, onChange, of }: { time: Time; onChange: (time: Time) => void; of?: string }) => {
  const since = dated(time.since);
  const until = dated(time.until);
  const now = (set: (value: Date) => void) => <Quick onClick={() => set(thisMinute())}>Now</Quick>;
  const named = (name: string) => (of ? `${of} ${name}` : name);
  return (
    <p className="text-xs leading-6 text-muted-foreground">
      There from
      <TimeChip
        name={named("from")}
        icon={CalendarClock}
        value={since}
        label={since ? timeLabel(since) : "always"}
        clear="Always"
        quick={now}
        onChange={(next) => onChange({ ...time, since: next?.toISOString() ?? null })}
      />
      until
      <TimeChip
        name={named("until")}
        icon={Clock}
        value={until}
        near={since}
        wrong={isBackwards(time)}
        label={until ? timeLabel(until, since) : "still there"}
        clear="Still there"
        quick={now}
        onChange={(next) => onChange({ ...time, until: next?.toISOString() ?? null })}
      />
    </p>
  );
};

/** One thing to pick: a click picks it, or lets go of it. */
const Choice = ({ icon, title, meta, picked, onPick }: { icon: ReactNode; title: ReactNode; meta?: ReactNode; picked?: boolean; onPick: () => void }) => (
  <button
    type="button"
    aria-pressed={picked}
    onClick={onPick}
    className={cn(
      "flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-hidden hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
      picked && "bg-primary/10 hover:bg-primary/15",
    )}
  >
    {icon}
    <span className="min-w-0 truncate font-medium">{title}</span>
    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{meta}</span>
    {picked && <Check className="size-4 shrink-0 text-primary" />}
  </button>
);

const Search = ({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (value: string) => void; placeholder: string; autoFocus?: boolean }) => (
  <Input
    value={value}
    autoFocus={autoFocus}
    aria-label={placeholder.replace(/…$/, "")}
    placeholder={placeholder}
    onChange={(event) => onChange(event.target.value)}
    // Enter in a search is not a save.
    onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
  />
);

const Nothing = ({ children }: { children: ReactNode }) => <p className="px-2 py-1.5 text-sm text-muted-foreground">{children}</p>;

/** What tells two parts of a kind apart. */
const partMeta = (part: PartRefFragment) => {
  const make = partMake(part);
  return [kindLabel(part.kind), make !== partTitle(part) && make, part.serialNumber && `no. ${part.serialNumber}`].filter(Boolean).join(" · ");
};

const AddPart = ({ taken, onAdd }: { taken: ReadonlySet<string>; onAdd: (part: PartRefFragment) => void }) => {
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 300);
  const { data, previousData, error } = useGetPartsQuery({
    variables: { filters: { standing: true, ...(search && { search }) }, ordering: NEWEST, pagination: { limit: OFFERED + taken.size } },
  });
  const found = (data ?? previousData)?.parts.filter(({ id }) => !taken.has(id)).slice(0, OFFERED);
  return (
    <div className="grid gap-1.5">
      <Search value={typed} onChange={setTyped} placeholder="Add a part by name, model or serial number…" />
      {error && <ErrorNote error={error} title="Couldn't search the parts" />}
      <div className="grid">
        {found?.map((part) => (
          <Choice key={part.id} icon={<PartIcon kind={part.kind} />} title={partTitle(part)} meta={partMeta(part)} onPick={() => onAdd(part)} />
        ))}
        {found?.length === 0 && <Nothing>{search ? "No part has that in its name, model or serial number." : "No other part is known yet."}</Nothing>}
      </div>
    </div>
  );
};

const PartsFields = ({ setup, add }: { setup: DetailSetupFragment; add: readonly PartRefFragment[] }) => {
  const [stays, setStays] = useState<PartStay[]>(() => thereFirst(withParts(staysOf(setup), add)));
  const [save] = useSetSetupPartsMutation({ refetchQueries: HARDWARE_REFRESH });
  const { submit, submitting } = useDialogSubmit(() => save({ variables: { input: setupPartsInput(setup.id, stays) } }), {
    errorTitle: "Couldn't save its parts",
  });
  const taken = useMemo(() => new Set(stays.filter(({ until }) => !until).map(({ part }) => part.id)), [stays]);
  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Parts of {setup.name}</DialogTitle>
        <DialogDescription>What was acquired with a part while it was there counts as acquired on this setup. When one is swapped, say until when it was there; remove it only if it never was.</DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-4">
        {stays.length > 0 && (
          <ul className="grid divide-y divide-border/50">
            {stays.map((stay, index) => {
              const title = partTitle(stay.part);
              return (
                <li key={`${stay.part.id}:${index}`} className="flex items-start gap-2 py-2 first:pt-0">
                  <PartIcon kind={stay.part.kind} className="mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">
                      <span className="font-medium">{title}</span> <span className="text-xs text-muted-foreground">{partMeta(stay.part)}</span>
                    </div>
                    <StayLine of={title} time={stay} onChange={(time) => setStays((all) => all.map((one, at) => (at === index ? { ...one, ...time } : one)))} />
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove ${title}`} onClick={() => setStays((all) => all.filter((_, at) => at !== index))}>
                    <X className="size-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <AddPart taken={taken} onAdd={(part) => setStays((all) => withParts(all, [part]))} />
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={submitting || stays.some(isBackwards)}>
          {submitting ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};

const Loading = ({ title, error }: { title: string; error?: Error }) => (
  <>
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      {!error && <DialogDescription>Loading…</DialogDescription>}
    </DialogHeader>
    {error && <ErrorNote error={error} title="Couldn't load the setup" />}
  </>
);

/** Which parts a setup has or had, and when. `add`: parts just dropped onto it. */
export const SetupPartsForm = ({ setup, add = [] }: { setup: string; add?: string[] }) => {
  // The list is sent back whole, so it starts from what the server has now, not from the cache.
  const loaded = useGetSetupQuery({ variables: { id: setup }, fetchPolicy: "network-only", nextFetchPolicy: "cache-first" });
  const added = useGetPartsQuery({ variables: { filters: { ids: add }, pagination: { limit: add.length } }, skip: add.length === 0 });
  if (!loaded.data || (add.length > 0 && !added.data)) return <Loading title="Parts" error={loaded.error ?? added.error} />;
  return <PartsFields setup={loaded.data.setup} add={added.data?.parts ?? []} />;
};

/** Say which of the instruments in no setup yet are this one. */
export const SetupInstrumentsForm = ({ setup }: { setup: string }) => {
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 300);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const named = useGetSetupQuery({ variables: { id: setup } }).data?.setup.name;
  const { data, previousData, error } = useGetInstrumentsQuery({
    variables: { filters: { ungrouped: true, ...(search && { search }) }, ordering: NEWEST, pagination: { limit: 50 } },
  });
  const found = (data ?? previousData)?.instruments;
  const [put] = useSetInstrumentSetupMutation();
  const { submit, submitting } = useDialogSubmit(
    async () => {
      const all = [...picked];
      for (const [index, instrument] of all.entries()) {
        await put({ variables: { input: { instrument, setup } }, refetchQueries: index === all.length - 1 ? HARDWARE_REFRESH : [] });
      }
    },
    { errorTitle: "Couldn't add the instruments" },
  );
  const toggle = (id: string) =>
    setPicked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Instruments of {named ?? "the setup"}</DialogTitle>
        <DialogDescription>An instrument is new each time the hardware changes. Pick those that are this machine; only ones in no setup yet are listed.</DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-2">
        <Search autoFocus value={typed} onChange={setTyped} placeholder="Search instruments…" />
        {error && <ErrorNote error={error} title="Couldn't load the instruments" />}
        <div className="grid">
          {found?.map((instrument) => (
            <Choice
              key={instrument.id}
              icon={<PartIcon kind="BODY" />}
              title={instrumentTitle(instrument)}
              meta={[partNames(elementsOf(instrument), OBJECTIVES).join(", "), `${instrument.datasetCount.toLocaleString()} datasets`].filter(Boolean).join(" · ")}
              picked={picked.has(instrument.id)}
              onPick={() => toggle(instrument.id)}
            />
          ))}
          {found?.length === 0 && <Nothing>{search ? "No instrument without a setup has that in its name." : "Every instrument is in a setup already."}</Nothing>}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={submitting || picked.size === 0}>
          {submitting ? "Adding…" : picked.size > 1 ? `Add ${picked.size}` : "Add"}
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};

/** An existing setup, or the name of one to add. */
type Target = { id: string } | { name: string };

const SetupChoice = ({ target, onPick, current }: { target: Target | null; onPick: (target: Target | null) => void; current?: string }) => {
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 300);
  const { data, previousData, error } = useGetSetupsQuery({
    variables: { filters: search ? { search } : undefined, ordering: BY_NAME, pagination: { limit: 50 } },
  });
  const found = (data ?? previousData)?.setups.filter(({ id }) => id !== current);
  const name = typed.trim();
  const isKnown = found?.some((setup) => setup.name.toLowerCase() === name.toLowerCase());
  const pick = (next: Target, picked: boolean) => onPick(picked ? null : next);
  return (
    <div className="grid gap-1.5">
      <Search
        autoFocus
        value={typed}
        onChange={(next) => {
          setTyped(next);
          // A new one is named by what is typed: it changes with it.
          if (target && "name" in target) onPick(null);
        }}
        placeholder="Search setups, or name a new one…"
      />
      {error && <ErrorNote error={error} title="Couldn't load the setups" />}
      <div className="grid">
        {found?.map((setup) => {
          const picked = !!target && "id" in target && target.id === setup.id;
          return (
            <Choice key={setup.id} icon={<Wrench className="size-3.5 shrink-0 text-muted-foreground" />} title={setup.name} meta={setup.category} picked={picked} onPick={() => pick({ id: setup.id }, picked)} />
          );
        })}
        {name && !isKnown && (
          <Choice
            icon={<Plus className="size-3.5 shrink-0 text-muted-foreground" />}
            title={`New setup “${name}”`}
            picked={!!target && "name" in target}
            onPick={() => pick({ name }, !!target && "name" in target)}
          />
        )}
        {found?.length === 0 && !name && <Nothing>No {current ? "other " : ""}setup yet. Type a name to add one.</Nothing>}
      </div>
    </div>
  );
};

/** Say which setup parts or instruments are on, making it when there is none yet. */
export const PutInSetupForm = ({ parts = [], instruments = [] }: { parts?: string[]; instruments?: string[] }) => {
  const { closeDialog } = useDialog();
  const [target, setTarget] = useState<Target | null>(null);
  const [time, setTime] = useState<Time>({ since: null, until: null });
  const ofParts = useGetPartsQuery({ variables: { filters: { ids: parts }, pagination: { limit: parts.length } }, skip: parts.length === 0 });
  const ofInstruments = useGetInstrumentsQuery({ variables: { filters: { ids: instruments }, pagination: { limit: instruments.length } }, skip: instruments.length === 0 });
  const [fresh] = useGetSetupLazyQuery({ fetchPolicy: "network-only" });
  const [create] = useCreateSetupMutation({ refetchQueries: ["GetSetups", "SetupOptions"] });
  const [putParts] = useSetSetupPartsMutation({ refetchQueries: HARDWARE_REFRESH });
  const [putInstrument] = useSetInstrumentSetupMutation({ refetchQueries: HARDWARE_REFRESH });
  // A second try after a failure goes on with the setup the first one made.
  const made = useRef<{ name: string; id: string } | null>(null);

  const foundParts = ofParts.data?.parts ?? [];
  const foundInstruments = ofInstruments.data?.instruments ?? [];
  const names = [...foundParts.map(partTitle), ...foundInstruments.map(instrumentTitle)];
  const count = parts.length + instruments.length;
  const what = count === 1 ? (names[0] ?? "it") : `${count} ${parts.length ? "parts" : "instruments"}`;
  const isReady = foundParts.length === parts.length && foundInstruments.length === instruments.length;
  const current = instruments.length === 1 && parts.length === 0 ? foundInstruments[0]?.setup : null;

  const setupOf = async (picked: Target): Promise<string> => {
    if ("id" in picked) return picked.id;
    if (made.current?.name === picked.name) return made.current.id;
    const id = (await create({ variables: { input: { name: picked.name } } })).data?.createSetup.id;
    if (!id) throw new Error("The setup was not made");
    made.current = { name: picked.name, id };
    return id;
  };

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!target) throw new Error("Pick a setup");
      const setup = await setupOf(target);
      if (foundParts.length > 0) {
        // The list is sent back whole: onto what the server has now.
        const { data, error } = await fresh({ variables: { id: setup } });
        if (error) throw error;
        if (!data) throw new Error("The setup could not be read");
        await putParts({ variables: { input: setupPartsInput(setup, withParts(staysOf(data.setup), foundParts, time)) } });
      }
      for (const instrument of instruments) await putInstrument({ variables: { input: { instrument, setup } } });
    },
    { errorTitle: `Couldn't put ${what} in the setup` },
  );
  const takeOut = useDialogSubmit(() => putInstrument({ variables: { input: { instrument: instruments[0]!, setup: null } } }), {
    errorTitle: `Couldn't take ${what} out`,
  });

  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Put {what} in a setup</DialogTitle>
        <DialogDescription>
          {current
            ? `It is in ${current.name} now. Pick another to move it there.`
            : parts.length > 0
              ? "The physical machine it is on. What was acquired with it while it was there counts as acquired on the setup."
              : "The physical machine it is. What was acquired on it counts as acquired on the setup."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-3">
        {(ofParts.error ?? ofInstruments.error) && <ErrorNote error={(ofParts.error ?? ofInstruments.error)!} title="Couldn't load what to put in" />}
        <SetupChoice target={target} onPick={setTarget} current={current?.id} />
        {parts.length > 0 && <StayLine time={time} onChange={setTime} />}
      </DialogBody>
      <DialogFooter>
        {current && (
          <Button type="button" variant="outline" disabled={takeOut.submitting} onClick={() => void takeOut.submit()}>
            Take out of {current.name}
          </Button>
        )}
        {!current && (
          <Button type="button" variant="ghost" onClick={closeDialog}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={!target || !isReady || submitting || isBackwards(time)}>
          {submitting ? "Saving…" : current ? "Move" : "Put in"}
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};
