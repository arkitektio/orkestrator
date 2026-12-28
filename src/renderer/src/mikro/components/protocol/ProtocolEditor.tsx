import { useDialog } from "@/core/dialogs/registry";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Form } from "@/core/ui/form";
import { Switch } from "@/core/ui/switch";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { FlaskConical, PackagePlus, Pencil, Plus, Users, X } from "lucide-react";
import type { PlateEditor } from "platejs/react";
import { createContext, type MutableRefObject, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { type UseFieldArrayReturn, useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";
import { type DetailProtocolFragment, KindCategory, RoleDirection, useCreateProtocolMutation, useUpdateProtocolMutation } from "../../api/graphql";
import { documentOf, documentToSend, ProcedureEditor, protocolNameOf, ProtocolSheet } from "../entity/ProtocolDocument";
import { GlyphTile, type IconChoice, IconChoices } from "../entity/reagentIcons";
import { blankDeclaration, DeclarationRowFields, declarationsOf, ParameterDeclarations } from "../../forms/entity/ParameterDeclarations";
import { keyOf } from "../entity/parameterKeys";
import { Panel } from "../knowledge/parts";
import { mentionedFromDeclarations, type ParameterMentionHost, ParameterMentionProvider, removeParameterMentions, renameParameterMentions } from "./parameterMentions";
import { freshName, participantIcon, participantName, participantSentence, roleKeyOf } from "./participants";
import { CountPills, KindPicker, Label } from "./parts";
import { blankRole, durationOf, type ProtocolValues, type RecordAfter, type RoleRow, protocolValuesOf, rolesOf, setupNeedOf } from "./protocolForm";
import { BookingPanel } from "./BookingPanel";
import { mentionedFromRows, mentionedKeys, type ParticipantDraft, removeRoleMentions, type RoleMentionHost, RoleMentionProvider, renameMentions } from "./roleMentions";

/** The participants the steps name, or null while they name none (then nothing is "not mentioned"). */
const MentionedContext = createContext<ReadonlySet<string> | null>(null);

const sameKeys = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((key) => b.has(key));

/** The id of the editor's form, so a Save button in the page bar can submit it. */
export const PROTOCOL_FORM = "protocol-editor";

/** What a participant is to the event: done to, put in, or made by it. */
const TAKES_PART: IconChoice<RoleDirection>[] = [
  { value: RoleDirection.Through, label: "Done to", hint: "The event happens to it and it carries on", icon: Users },
  { value: RoleDirection.In, label: "Goes in", hint: "Taken in or used up", icon: FlaskConical },
  { value: RoleDirection.Out, label: "Comes out", hint: "The event makes it", icon: PackagePlus },
];

/** What can be changed of the participant at `roles.<index>`: in its card, and in its chip in the steps. */
const RoleFields = ({ index }: { index: number }) => {
  const form = useFormContext<ProtocolValues>();
  const row = useWatch({ control: form.control, name: `roles.${index}` });
  const set = <K extends keyof RoleRow>(key: K, value: RoleRow[K]) => form.setValue(`roles.${index}.${key}` as never, value as never, { shouldDirty: true });
  if (!row) return null;
  return (
    <div className="grid gap-3">
      <StringField name={`roles.${index}.key`} label="Called" description="The word it goes by in the steps and in an event: subject, virus, slice." />
      <div className="grid gap-1.5">
        <Label>Takes part as</Label>
        <IconChoices compact label="Takes part as" options={TAKES_PART} value={row.direction} onChange={(next) => set("direction", next)} />
      </div>
      <div className="grid gap-1.5">
        <Label>Only these kinds</Label>
        <KindPicker value={row.kinds} onChange={(next) => set("kinds", next)} tags={row.tags ?? []} onTagsChange={(next) => set("tags", next)} category={row.category === "ANY" ? undefined : row.category} />
      </div>
      <div className="grid gap-1.5">
        <Label>How many</Label>
        <CountPills
          min={row.min}
          max={row.max}
          onChange={(range) => {
            set("min", range.min);
            set("max", range.max);
          }}
        />
      </div>
      {row.direction !== RoleDirection.Out && (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="grid gap-0.5">
            May be unknown
            <span className="text-xs text-muted-foreground">An event can say only its kind, where nobody knows which one it was.</span>
          </span>
          <Switch size="sm" checked={row.allowUnknown} onCheckedChange={(next) => set("allowUnknown", next)} />
        </label>
      )}
      <div className="grid gap-1.5">
        <Label>Noted for each one</Label>
        <ParameterDeclarations name={`roles.${index}.parameters`} placeholder="volume" />
      </div>
    </div>
  );
};

/** A participant's chip, opened: found once by its key, so renaming it keeps the popover on it. */
const RoleEdit = ({ itemKey }: { itemKey: string }) => {
  const form = useFormContext<ProtocolValues>();
  const [index] = useState(() => form.getValues("roles").findIndex((row) => keyOf(row.key) === itemKey));
  return index < 0 ? null : <RoleFields index={index} />;
};

/** A value's chip, opened: its name, what sort it is, a unit or choices. */
const ParameterEdit = ({ itemKey }: { itemKey: string }) => {
  const form = useFormContext<ProtocolValues>();
  const [index] = useState(() => (form.getValues("parameters") ?? []).findIndex((row) => keyOf(row.key) === itemKey));
  return index < 0 ? null : (
    <div className="grid gap-1.5">
      <Label>Noted at each event</Label>
      <DeclarationRowFields name={`parameters.${index}`} placeholder="temperature" stacked />
    </div>
  );
};

/** Two names the same: a rename stops at the last free one, so mentions never merge. */
const taken = (keys: readonly string[], key: string) => keys.filter((other) => other === key).length > 1;

/** One participant, as a line: its picture, "One Mouse", what it is called. The pencil opens what can be changed. */
const ParticipantRow = ({ index, onRemove }: { index: number; onRemove: () => void }) => {
  const form = useFormContext<ProtocolValues>();
  const row = useWatch({ control: form.control, name: `roles.${index}` });
  const [open, setOpen] = useState(false);
  const Icon = participantIcon(row);
  const noted = (row.parameters ?? []).map((parameter) => parameter.key).filter(Boolean);
  const mentioned = useContext(MentionedContext);
  const unmentioned = mentioned !== null && !!keyOf(row.key) && !mentioned.has(keyOf(row.key));
  return (
    <div className="rounded-lg border border-border/60">
      <div className="flex items-center gap-3 p-2.5">
        <GlyphTile icon={Icon} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium first-letter:uppercase">{participantSentence(row)}</span>
          <span className="truncate text-xs text-muted-foreground">
            called “{row.key || "…"}”{noted.length > 0 && ` · noting ${noted.join(", ")}`}
            {row.allowUnknown && row.direction !== RoleDirection.Out && " · may be unknown"}
            {unmentioned && <span className="italic"> · not in the steps, so recording won't ask for it</span>}
          </span>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(!open)} aria-label="Change" aria-expanded={open}>
          <Pencil className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove">
          <X className="h-4 w-4" />
        </Button>
      </div>
      {open && (
        <div className="border-t border-border/60 p-3">
          <RoleFields index={index} />
        </div>
      )}
    </div>
  );
};

/** One side of the procedure: what it is done to, what is applied, or what comes out, and a way to add to it. */
const Side = ({
  title,
  direction,
  empty,
  add,
  rows,
  onAdd,
  onRemove,
}: {
  title: string;
  direction: RoleDirection;
  empty: string;
  add: string;
  rows: readonly { id: string; index: number }[];
  onAdd: (direction: RoleDirection) => void;
  onRemove: (index: number) => void;
}) => (
  <div className="grid content-start gap-2">
    <Label>{title}</Label>
    {rows.length === 0 && <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">{empty}</p>}
    {rows.map((row) => (
      <ParticipantRow key={row.id} index={row.index} onRemove={() => onRemove(row.index)} />
    ))}
    <Button type="button" variant="outline" size="sm" className="justify-self-start border-dashed" onClick={() => onAdd(direction)}>
      <Plus className="mr-1 h-3 w-3" /> {add}
    </Button>
  </div>
);

type EditorState = {
  protocol?: DetailProtocolFragment;
  recordFor?: RecordAfter;
  initial?: ProtocolValues;
  onCancel: () => void;
  editorRef: MutableRefObject<PlateEditor | null>;
  roles: UseFieldArrayReturn<ProtocolValues, "roles">;
  side: (direction: RoleDirection) => { id: string; index: number }[];
  addParticipant: (direction: RoleDirection) => void;
  onSteps: (value: readonly unknown[]) => void;
  save: () => void;
  saving: boolean;
  /** Why it could not be saved: no title. */
  nameError: string | null;
};

const EditorContext = createContext<EditorState | null>(null);

const useEditor = () => {
  const state = useContext(EditorContext);
  if (!state) throw new Error("ProtocolSteps and ProtocolEditorRail render inside a ProtocolEditor");
  return state;
};

/**
 * A procedure, written on a page. It holds the form and renders `children`,
 * which place its two parts: `ProtocolSteps` (the written steps, the page's
 * body, opening with the protocol's name as their title; participants and
 * values are named there first, with @ and #) and `ProtocolEditorRail` (who takes part and what is noted, the
 * sidebar). Wrap the whole page so both are inside it. With `protocol`, an
 * edit: the save is its next version. `onSaved` gets the protocol as saved.
 */
export const ProtocolEditor = ({
  protocol,
  recordFor,
  initial,
  onSaved,
  onCancel,
  children,
}: {
  protocol?: DetailProtocolFragment;
  recordFor?: RecordAfter;
  /** What a new protocol starts as: a template's participants. */
  initial?: ProtocolValues;
  onSaved: (saved: DetailProtocolFragment) => void;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const form = useForm<ProtocolValues>({ defaultValues: initial ?? protocolValuesOf(protocol, recordFor) });
  const editorRef = useRef<PlateEditor | null>(null);
  const roles = useFieldArray({ control: form.control, name: "roles" });
  const [create] = useCreateProtocolMutation({ refetchQueries: ["GetProtocols", "GetPlayableProtocols"] });
  const [update] = useUpdateProtocolMutation({ refetchQueries: ["GetProtocols", "GetProtocol", "GetPlayableProtocols"] });
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const { openDialog } = useDialog();
  const watched = useWatch({ control: form.control, name: "roles" });
  const listed = roles.fields.map((field, index) => ({ id: field.id, index, direction: watched?.[index]?.direction ?? field.direction }));
  const addParticipant = (direction: RoleDirection) =>
    openDialog("addparticipant", { direction, taken: form.getValues("roles").map((row) => row.key), onAdd: (row) => roles.append(row) });

  // "@" in the steps: the participants to name; a new word is a participant of that name, its chip opened to say what it takes.
  const { append, remove } = roles;
  const openingRole = useRef<string | null>(null);
  const addRole = useCallback(
    (draft: ParticipantDraft) => {
      const keys = form.getValues("roles").map((row) => keyOf(row.key));
      const kinds = draft.kinds ?? [];
      const tags = draft.tags ?? [];
      const key = draft.key ? freshName(roleKeyOf(draft.key), keys) : participantName("KINDS", kinds, keys, tags);
      const applied = tags.length > 0 || draft.category === KindCategory.Reagent;
      append(blankRole({ key, kinds, tags, direction: draft.direction ?? (applied ? RoleDirection.In : RoleDirection.Through) }));
      openingRole.current = key;
      return key;
    },
    [form, append],
  );
  const removeRole = useCallback(
    (key: string) => {
      const index = form.getValues("roles").findIndex((row) => keyOf(row.key) === key);
      if (index >= 0) remove(index);
      if (editorRef.current) removeRoleMentions(editorRef.current, key);
    },
    [form, remove],
  );
  const roleHost = useMemo<RoleMentionHost>(
    () => ({ items: mentionedFromRows(watched ?? []), add: addRole, remove: removeRole, Edit: RoleEdit, opening: openingRole }),
    [watched, addRole, removeRole],
  );

  // "#" in the steps: the values noted at each event, named the same way.
  const watchedParameters = useWatch({ control: form.control, name: "parameters" });
  const openingParameter = useRef<string | null>(null);
  const addParameter = useCallback(
    (typed: string) => {
      const rows = form.getValues("parameters") ?? [];
      const key = freshName(keyOf(typed), rows.map((row) => keyOf(row.key)));
      form.setValue("parameters", [...rows, { ...blankDeclaration(), key }], { shouldDirty: true });
      openingParameter.current = key;
      return key;
    },
    [form],
  );
  const removeParameter = useCallback(
    (key: string) => {
      const rows = form.getValues("parameters") ?? [];
      form.setValue(
        "parameters",
        rows.filter((row) => keyOf(row.key) !== key),
        { shouldDirty: true },
      );
      if (editorRef.current) removeParameterMentions(editorRef.current, key);
    },
    [form],
  );
  const parameterHost = useMemo<ParameterMentionHost>(
    () => ({ items: mentionedFromDeclarations(watchedParameters ?? []), add: addParameter, remove: removeParameter, Edit: ParameterEdit, opening: openingParameter }),
    [watchedParameters, addParameter, removeParameter],
  );

  // What the steps name, for "not mentioned in the steps"; only once they name anyone.
  const [mentioned, setMentioned] = useState<ReadonlySet<string>>(() => mentionedKeys(documentOf(protocol) ?? []));
  const onSteps = useCallback((value: readonly unknown[]) => {
    const next = mentionedKeys(value);
    setMentioned((before) => (sameKeys(before, next) ? before : next));
  }, []);

  // A participant renamed keeps its mentions: they follow its key (as saved), never onto a name another one has.
  const keysByField = useRef(new Map<string, string>());
  useEffect(() => {
    const keys = roles.fields.map((field, index) => keyOf(watched?.[index]?.key ?? field.key));
    roles.fields.forEach((field, index) => {
      const key = keys[index]!;
      const before = keysByField.current.get(field.id);
      if (!key || key === before || taken(keys, key)) return;
      if (before && editorRef.current) renameMentions(editorRef.current, before, key);
      keysByField.current.set(field.id, key);
    });
  }, [watched, roles.fields]);

  // A value renamed keeps its mentions too. Its rows are matched by place: one added or removed renames nothing.
  const parameterKeys = useRef<string[] | null>(null);
  useEffect(() => {
    const keys = (watchedParameters ?? []).map((row) => keyOf(row.key));
    const before = parameterKeys.current;
    if (before && before.length === keys.length) {
      keys.forEach((key, index) => {
        const was = before[index]!;
        if (!key || taken(keys, key)) keys[index] = was;
        else if (was && key !== was && editorRef.current) renameParameterMentions(editorRef.current, was, key);
      });
    }
    parameterKeys.current = keys;
  }, [watchedParameters]);

  const save = form.handleSubmit(async (values) => {
    // Its name is its document's title, the first block.
    const document = documentToSend(editorRef.current);
    const name = protocolNameOf(document);
    // Not a form error: no field holds the name, and an error on none would refuse every later submit.
    setNameError(name ? null : "Give it a name: the heading the steps start with.");
    if (!name) return;
    const fields = {
      name,
      document,
      roles: rolesOf(values.roles),
      parameters: declarationsOf(values.parameters),
      durationMinutes: durationOf(values.durationMinutes),
    };
    const setupNeed = setupNeedOf(values);
    setSaving(true);
    try {
      const saved = protocol
        ? (
            await update({
              variables: {
                // A need taken away is said so: left out, the one it had is kept.
                input: { id: protocol.id, ...fields, change: values.change || undefined, setupNeed, needsNoSetup: !setupNeed && !!protocol.setupNeed },
              },
            })
          ).data?.updateProtocol
        : (await create({ variables: { input: { ...fields, setupNeed } } })).data?.createProtocol;
      if (saved) onSaved(saved);
    } catch (error) {
      reportError(error, "Couldn't save the protocol");
    } finally {
      setSaving(false);
    }
  });

  // New each render, like the form's own context: `listed` follows the watched roles.
  const state: EditorState = {
    protocol,
    recordFor,
    initial,
    onCancel,
    editorRef,
    roles,
    side: (direction) => listed.filter((row) => row.direction === direction),
    addParticipant,
    onSteps,
    save: () => void save(),
    saving,
    nameError,
  };

  return (
    <Form {...form}>
      <EditorContext.Provider value={state}>
        <MentionedContext.Provider value={mentioned.size > 0 ? mentioned : null}>
          <RoleMentionProvider value={roleHost}>
            <ParameterMentionProvider value={parameterHost}>{children}</ParameterMentionProvider>
          </RoleMentionProvider>
        </MentionedContext.Provider>
      </EditorContext.Provider>
    </Form>
  );
};

/**
 * The page's body while editing: the protocol as a document, its name the
 * title and its written steps under it, front and centre. Who takes part is
 * named in the steps with @, what is noted with #; the sidebar
 * (`ProtocolEditorRail`) lists them to change. `head` is the small line above
 * the title: where it is.
 */
export const ProtocolSteps = ({ head, meta }: { head?: ReactNode; meta?: ReactNode }) => {
  const { protocol, recordFor, initial, onCancel, editorRef, onSteps, save, saving, nameError } = useEditor();
  // A new one starts with its title waiting to be written (a template's name, if it has one).
  const [document] = useState(() => documentOf(protocol, { name: protocol?.name ?? initial?.name ?? "", authoritative: true }));
  return (
    <form
      id={PROTOCOL_FORM}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <ProtocolSheet head={head} meta={meta}>
        <ProcedureEditor
          key={protocol?.id ?? "new"}
          initial={document}
          media={protocol?.media}
          editorRef={editorRef}
          onValueChange={onSteps}
          titled
          contentClassName="min-h-[50vh] text-[1.05rem]"
        />
        {nameError && (
          <p role="alert" className="text-sm text-destructive">
            {nameError}
          </p>
        )}
        {protocol && (
          <div className="max-w-xl">
            <StringField name="change" label="What changed" description="Kept with the version. Optional, at most 100 characters." />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {initial ? "Back to templates" : "Cancel"}
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : recordFor && !protocol ? "Save and record" : "Save"}
          </Button>
        </div>
      </ProtocolSheet>
    </form>
  );
};

/** The sidebar while editing: who takes part, by what they are to it, and what is noted at each event. */
export const ProtocolEditorRail = () => {
  const { roles, side, addParticipant } = useEditor();
  return (
    <div className="flex flex-col gap-6 overflow-y-auto p-4">
      <Panel title="Participants" count={roles.fields.length} className="gap-0">
        <div className="grid gap-4">
          <Side
            title="What it is done to"
            direction={RoleDirection.Through}
            empty="Nothing yet: the animal, the slice, the culture."
            add="Add what it is done to"
            rows={side(RoleDirection.Through)}
            onAdd={addParticipant}
            onRemove={roles.remove}
          />
          <Side
            title="What goes in"
            direction={RoleDirection.In}
            empty="Nothing named: an antibody, a virus, a fixative."
            add="Add what goes in"
            rows={side(RoleDirection.In)}
            onAdd={addParticipant}
            onRemove={roles.remove}
          />
          <Side
            title="What comes out"
            direction={RoleDirection.Out}
            empty="Nothing new: the event only changes what went in."
            add="Add what comes out"
            rows={side(RoleDirection.Out)}
            onAdd={addParticipant}
            onRemove={roles.remove}
          />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Name one in the steps with @ (“add the @antibody”): a new name is a new participant, and its chip opens to say what it takes. Recording an event asks only for the participants and values the steps name.
        </p>
      </Panel>
      <Panel title="Noted for each event">
        <p className="mb-2 text-xs text-muted-foreground">Name one in the steps with # (“keep it at #temperature”), or add it here.</p>
        <ParameterDeclarations name="parameters" empty="Nothing yet: a temperature, a duration." placeholder="duration" />
      </Panel>
      <BookingPanel />
    </div>
  );
};
