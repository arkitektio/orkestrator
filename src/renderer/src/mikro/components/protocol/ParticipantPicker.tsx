import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import Timestamp from "@/core/ui/timestamp";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useDebounce } from "@uidotdev/usehooks";
import { Check, ChevronLeft, ChevronRight, CircleHelp, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import {
  KindCategory,
  type ParticipantKindFragment,
  type ParticipantOptionFragment,
  type ProtocolRoleFragment,
  RoleDirection,
  useCreateEntityMutation,
  useEntityOptionsLazyQuery,
  useNextThingNameQuery,
  useParticipantKindsQuery,
  useParticipantsOfKindQuery,
} from "../../api/graphql";
import { ParameterFields } from "../../forms/entity/parameterFields";
import { ExpiryHint } from "../entity/Expiry";
import { KindTile } from "../entity/kindIcons";
import { useKindPicker } from "../entity/pickers";
import { DIRECTION_WORD, roleCount, roleIcon } from "../entity/roles";
import { hasToFindOut, isFull, kindsAdmitted, type ParticipantRow } from "./recordRows";

/** One picked, as the text names it; `kind` once it is known. */
export type Known = { id: string; name: string; kind?: ParticipantKindFragment };

/** What one of a kind is called: a reagent comes in lots, anything else by its kind. */
const oneOf = (kind: Pick<ParticipantKindFragment, "category" | "label">) => (kind.category === KindCategory.Reagent ? "lot" : kind.label);

/**
 * Who takes part in one role, picked from its chip in the steps. First what kind: every kind
 * the role admits (any antibody: anti-NeuN, anti-GFP). Then which one of it: its lots (its
 * animals, its slices), the last used first, or a new one. A role for one kind starts at its
 * lots. Those picked stand on top, with what the protocol notes of each. Where the protocol
 * lets one be unknown, its kind is enough: "Not known which".
 */
export const ParticipantPicker = ({
  role,
  rows,
  known,
  kinds,
  container,
  mayBeUnknown = false,
  onPick,
  onMake,
  onUnknown,
  onRemove,
  onClose,
}: {
  role: ProtocolRoleFragment;
  /** All of the form's rows: a row's fields are named by its place among them. */
  rows: readonly ParticipantRow[];
  known: ReadonlyMap<string, Known>;
  /** The kinds seen so far, by id: what a new or an unknown one is. */
  kinds: ReadonlyMap<string, ParticipantKindFragment>;
  container?: HTMLElement | null;
  /** One nobody knows but by its kind can fill the role. */
  mayBeUnknown?: boolean;
  onPick: (option: ParticipantOptionFragment | Known) => void;
  /** One the event makes: it is made as the event is recorded. */
  onMake: (kind: ParticipantKindFragment, name: string) => void;
  /** Nobody knows which one of the kind it was; `index`: of one picked before. */
  onUnknown: (kind: ParticipantKindFragment, index?: number) => void;
  onRemove: (index: number) => void;
  onClose: () => void;
}) => {
  const own = rows.map((row, index) => ({ row, index })).filter(({ row }) => row.role === role.key);
  const full = role.max !== 1 && isFull(rows, role) && !hasToFindOut(rows, role);
  const Icon = roleIcon(role);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent container={container} className="max-w-[min(calc(100%-2rem),32rem)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="size-4 text-muted-foreground" />
            <span className="first-letter:uppercase">{role.implicit ? "Reagents used" : role.key}</span>
          </DialogTitle>
          <DialogDescription>
            {admitted(role)} · {roleCount(role)}, {DIRECTION_WORD[role.direction]}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {own.length > 0 && (
            <ul className="grid gap-1">
              {own.map(({ row, index }) => (
                <PickedRow key={row.entity ?? `new:${index}`} row={row} index={index} role={role} known={known} kinds={kinds} onUnknown={mayBeUnknown ? (kind) => onUnknown(kind, index) : undefined} onRemove={() => onRemove(index)} />
              ))}
            </ul>
          )}
          {full ? (
            <p className="text-xs text-muted-foreground">That is all it takes. Remove one to pick another.</p>
          ) : (
            <KindThenLot role={role} picked={new Set(own.map(({ row }) => row.entity).filter(Boolean) as string[])} onPick={onPick} onMake={onMake} onUnknown={mayBeUnknown ? onUnknown : undefined} />
          )}
        </DialogBody>
        <div className="flex shrink-0 justify-end">
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** "anti-NeuN or any antibody": what a role takes. */
const admitted = (role: ProtocolRoleFragment) =>
  [...role.kinds.map((kind) => kind.label), ...role.categories.map((category) => `any ${category.toLowerCase()}`), ...role.tags.map((tag) => `any ${tag}`)].join(" or ") ||
  (role.implicit ? "Any reagent" : "Anything");

const PickedRow = ({
  row,
  index,
  role,
  known,
  kinds,
  onUnknown,
  onRemove,
}: {
  row: ParticipantRow;
  index: number;
  role: ProtocolRoleFragment;
  known: ReadonlyMap<string, Known>;
  kinds: ReadonlyMap<string, ParticipantKindFragment>;
  onUnknown?: (kind: ParticipantKindFragment) => void;
  onRemove: () => void;
}) => {
  const [searchEntities] = useEntityOptionsLazyQuery();
  const isNew = row.mode === "new";
  const entity = row.entity ? known.get(row.entity) : undefined;
  const isUnknown = row.mode === "unknown";
  const kind = isNew || isUnknown ? kinds.get(row.kind ?? "") : entity?.kind;
  const name = isNew ? `New ${kind?.label ?? role.key}` : isUnknown ? `Unknown ${kind?.label ?? role.key}` : (entity?.name ?? "…");
  return (
    <li className="grid gap-2 rounded-lg bg-primary/5 px-2.5 py-2">
      <div className="flex min-w-0 items-center gap-2">
        {kind && <KindTile kind={kind} size="sm" />}
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className={isUnknown ? "italic text-muted-foreground" : "font-medium"}>{name}</span>
          {!isNew && !isUnknown && kind && <span className="text-muted-foreground"> · {kind.label}</span>}
        </span>
        {onUnknown && !isNew && !isUnknown && kind && (
          <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onUnknown(kind)}>
            Not known
          </Button>
        )}
        <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`Remove ${name}`}>
          <X />
        </Button>
      </div>
      {isNew && (
        <div className="grid grid-cols-2 gap-2">
          <StringField name={`participants.${index}.name`} label="Name" />
          <GraphQLSearchField name={`participants.${index}.partOf`} label="Part of" searchQuery={searchEntities} />
        </div>
      )}
      {role.parameters.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <ParameterFields name={`participants.${index}.parameters`} specs={role.parameters} />
        </div>
      )}
    </li>
  );
};

const KindThenLot = ({
  role,
  picked,
  onPick,
  onMake,
  onUnknown,
}: {
  role: ProtocolRoleFragment;
  picked: ReadonlySet<string>;
  onPick: (option: ParticipantOptionFragment | Known) => void;
  onMake: (kind: ParticipantKindFragment, name: string) => void;
  onUnknown?: (kind: ParticipantKindFragment) => void;
}) => {
  const makes = role.direction === RoleDirection.Out;
  const [chosen, setChosen] = useState<ParticipantKindFragment | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const input = useRef<HTMLInputElement>(null);
  const name = typed.trim();
  const search = useDebounce(name, 200);

  // A role for one kind has no kind to pick: straight to its lots.
  const single = role.kinds.length === 1 && !role.categories.length && !role.tags.length;
  const kindsQuery = useParticipantKindsQuery({
    variables: { filters: kindsAdmitted(role, single ? undefined : search || undefined) },
    skip: !!chosen,
    fetchPolicy: "cache-and-network",
  });
  const kindRows = (kindsQuery.data ?? kindsQuery.previousData)?.entityKinds;
  const kind = chosen ?? (single ? kindRows?.[0] : undefined) ?? null;
  const lotsQuery = useParticipantsOfKindQuery({
    variables: { kind: kind?.id ?? "", search: search || undefined },
    skip: !kind,
    fetchPolicy: "cache-and-network",
  });
  // While a search runs the last rows stay, unless they are another kind's.
  const before = lotsQuery.previousData?.entities;
  const lots = lotsQuery.data?.entities ?? (before?.[0]?.kind.id === kind?.id ? before : undefined);
  const { data: next } = useNextThingNameQuery({ variables: { kind: kind?.id ?? "" }, skip: !kind, fetchPolicy: "network-only" });
  const [createEntity] = useCreateEntityMutation({ refetchQueries: ["GetEntities", "ParticipantsOfKind"] });

  // A kind typed new is made only where the role takes a whole category (or anything): it could not be told a tag.
  const category = role.implicit ? KindCategory.Reagent : (role.categories[0] ?? (makes ? KindCategory.Specimen : undefined));
  const makesKind = !!category && !role.kinds.length && !role.tags.length;
  const kindPicker = useKindPicker(category ?? KindCategory.Specimen);

  const choose = (next: ParticipantKindFragment | null) => {
    setChosen(next);
    setTyped("");
    setError(null);
    input.current?.focus();
  };
  const run = (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    work()
      .catch(setError)
      .finally(() => setBusy(false));
  };
  const makeOne = (of: ParticipantKindFragment) => {
    const called = name || next?.nextThingName;
    if (makes) {
      onMake(of, called ?? "");
      setTyped("");
      return;
    }
    run(async () => {
      const { data } = await createEntity({ variables: { input: { kind: of.id, name: name || undefined } } });
      if (!data) throw new Error(`The ${oneOf(of)} wasn't made`);
      onPick(data.createEntity);
      setTyped("");
    });
  };

  const loadError = kindsQuery.error ?? lotsQuery.error;
  const newName = name || next?.nextThingName;
  const taken = lots?.some((lot) => lot.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="grid gap-2">
      <Command shouldFilter={false} className="h-auto rounded-lg border">
        {kind && !single && (
          <button type="button" onClick={() => choose(null)} className="flex min-w-0 items-center gap-1.5 px-2 pt-2 text-left text-xs text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-3.5 shrink-0" />
            <KindTile kind={kind} size="sm" />
            <span className="truncate font-medium text-foreground">{kind.label}</span>
            <span className="ml-auto shrink-0 pr-1">All kinds</span>
          </button>
        )}
        <CommandInput
          ref={input}
          autoFocus
          value={typed}
          onValueChange={setTyped}
          disabled={busy}
          placeholder={kind ? `Which ${oneOf(kind)}${kind.category === KindCategory.Reagent ? ` of ${kind.label}` : ""}?` : "What kind?"}
          onKeyDown={(event) => {
            if (event.key !== "Backspace" || typed || !chosen) return;
            event.preventDefault();
            choose(null);
          }}
        />
        {/* One height for both steps: the dialog does not jump between them. */}
        <CommandList className="h-64 p-1">
          {!kind &&
            kindRows?.map((option) => (
              <CommandItem key={option.id} value={`kind:${option.id}`} onSelect={() => choose(option)}>
                <KindTile kind={option} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{option.label}</span>
                <span className="shrink-0 text-muted-foreground">{countLabel(option)}</span>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </CommandItem>
            ))}
          {!kind && makesKind && name.length > 1 && !kindRows?.some((option) => option.label.toLowerCase() === name.toLowerCase()) && (
            <MakeItem
              label={`New kind “${name}”`}
              onSelect={() =>
                run(async () => {
                  const id = await kindPicker.create(name);
                  choose({ __typename: "EntityKind", id, key: name, label: name, category: category!, symbol: null });
                })
              }
            />
          )}
          {/* What the event makes is new, mostly: that comes first. */}
          {kind && makes && newName && !taken && <MakeItem label={`New ${kind.label} “${newName}”`} onSelect={() => makeOne(kind)} />}
          {kind &&
            lots?.map((lot) => (
              <CommandItem key={lot.id} value={`lot:${lot.id}`} onSelect={() => onPick(lot)}>
                <span className="flex size-5 shrink-0 items-center justify-center">{picked.has(lot.id) && <Check className="size-4 text-primary" />}</span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-medium">{lot.name}</span>
                  {lot.partOf && <span className="text-muted-foreground"> · of {lot.partOf.name}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                  <ExpiryHint on={lot.expiresOn} />
                  {lot.lastUsed && (
                    <span>
                      used <Timestamp date={lot.lastUsed} relative />
                    </span>
                  )}
                </span>
              </CommandItem>
            ))}
          {kind && !makes && newName && !taken && (
            <MakeItem label={`New ${oneOf(kind)} “${newName}”`} onSelect={() => makeOne(kind)} />
          )}
          {kind && onUnknown && !name && (
            <CommandItem value="unknown" onSelect={() => onUnknown(kind)}>
              <span className="flex size-5 shrink-0 items-center justify-center">
                <CircleHelp className="size-3.5" />
              </span>
              <span className="min-w-0 truncate text-sm">Not known which</span>
            </CommandItem>
          )}
          {(kind ? lots : kindRows) && <CommandEmpty>{kind ? `No ${oneOf(kind)} fits.` : "No kind fits."}</CommandEmpty>}
        </CommandList>
      </Command>
      <ErrorNote error={error ?? loadError} />
    </div>
  );
};

/** "3 lots", "12", "none yet". */
const countLabel = (kind: ParticipantKindFragment & { entityCount: number }) => {
  if (!kind.entityCount) return "none yet";
  return kind.category === KindCategory.Reagent ? `${kind.entityCount} lot${kind.entityCount === 1 ? "" : "s"}` : String(kind.entityCount);
};

const MakeItem = ({ label, onSelect }: { label: string; onSelect: () => void }) => (
  <CommandItem value={`make:${label}`} onSelect={onSelect}>
    <span className="flex size-5 shrink-0 items-center justify-center">
      <Plus className="size-3.5" />
    </span>
    <span className="min-w-0 truncate text-sm">{label}</span>
  </CommandItem>
);
