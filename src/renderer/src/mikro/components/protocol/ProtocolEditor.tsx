import { useDialog } from "@/core/dialogs/registry";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Form } from "@/core/ui/form";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { ArrowRight, FlaskConical, Pencil, Plus, Users, X } from "lucide-react";
import type { PlateEditor } from "platejs/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";
import { type DetailProtocolFragment, KindCategory, RoleDirection, useCreateProtocolMutation, useUpdateProtocolMutation } from "../../api/graphql";
import { documentOf, documentToSend, ProcedureEditor } from "../entity/ProtocolDocument";
import { GlyphTile, type IconChoice, IconChoices } from "../entity/reagentIcons";
import { declarationsOf, ParameterDeclarations } from "../../forms/entity/ParameterDeclarations";
import { Panel } from "../knowledge/parts";
import { participantIcon, participantSentence } from "./participants";
import { CountPills, KindPicker, Label } from "./parts";
import { type ProtocolValues, type RecordAfter, type RoleRow, protocolValuesOf, rolesOf } from "./protocolForm";
import { mentionedFromRows, mentionedKeys, type ParticipantDraft, RoleMentionProvider, renameMentions } from "./roleMentions";

/** The participants the steps name, or null while they name none (then nothing is "not mentioned"). */
const MentionedContext = createContext<ReadonlySet<string> | null>(null);

const sameKeys = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((key) => b.has(key));

/** The id of the editor's form, so a Save button in the page bar can submit it. */
export const PROTOCOL_FORM = "protocol-editor";

/** One participant, as a line: its picture, "One Mouse", what it is called. The pencil opens what can be changed. */
/** What goes in is either done to, or applied; a row can switch between the two. */
const TAKES_PART: IconChoice<RoleDirection>[] = [
  { value: RoleDirection.ActedOn, label: "Done to", hint: "The event happens to it and it carries on", icon: Users },
  { value: RoleDirection.Applied, label: "Applied", hint: "Put in or used up", icon: FlaskConical },
];

const ParticipantRow = ({ index, onRemove }: { index: number; onRemove: () => void }) => {
  const form = useFormContext<ProtocolValues>();
  const row = useWatch({ control: form.control, name: `roles.${index}` });
  const [open, setOpen] = useState(false);
  const Icon = participantIcon(row);
  const noted = (row.parameters ?? []).map((parameter) => parameter.key).filter(Boolean);
  const mentioned = useContext(MentionedContext);
  const unmentioned = mentioned !== null && !!row.key && !mentioned.has(row.key);
  const set = <K extends keyof RoleRow>(key: K, value: RoleRow[K]) => form.setValue(`roles.${index}.${key}` as never, value as never, { shouldDirty: true });
  return (
    <div className="rounded-lg border border-border/60">
      <div className="flex items-center gap-3 p-2.5">
        <GlyphTile icon={Icon} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium first-letter:uppercase">{participantSentence(row)}</span>
          <span className="truncate text-xs text-muted-foreground">
            called “{row.key || "…"}”{noted.length > 0 && ` · noting ${noted.join(", ")}`}
            {unmentioned && <span className="italic"> · not mentioned in the steps</span>}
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
        <div className="grid gap-3 border-t border-border/60 p-3">
          <StringField name={`roles.${index}.key`} label="Called" description="The word it goes by in an event: subject, virus, slice." />
          {row.direction !== RoleDirection.Out && (
            <div className="grid gap-1.5">
              <Label>Takes part as</Label>
              <IconChoices compact label="Takes part as" options={TAKES_PART} value={row.direction} onChange={(next) => set("direction", next)} />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label>Only these kinds</Label>
            <KindPicker value={row.kinds} onChange={(next) => set("kinds", next)} tags={row.tags ?? []} onTagsChange={(next) => set("tags", next)} />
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
          <div className="grid gap-1.5">
            <Label>Noted for each one</Label>
            <ParameterDeclarations name={`roles.${index}.parameters`} placeholder="volume" />
          </div>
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

/**
 * A procedure, written on a page: its steps, who takes part (roles, each a
 * card of plain choices), and what is noted each time. With `protocol`, an
 * edit: the save is its next version. `onSaved` gets the protocol as saved.
 */
export const ProtocolEditor = ({
  protocol,
  recordFor,
  initial,
  onSaved,
  onCancel,
}: {
  protocol?: DetailProtocolFragment;
  recordFor?: RecordAfter;
  /** What a new protocol starts as: a template's participants. */
  initial?: ProtocolValues;
  onSaved: (saved: DetailProtocolFragment) => void;
  onCancel: () => void;
}) => {
  const form = useForm<ProtocolValues>({ defaultValues: initial ?? protocolValuesOf(protocol, recordFor) });
  const editorRef = useRef<PlateEditor | null>(null);
  const roles = useFieldArray({ control: form.control, name: "roles" });
  const [create] = useCreateProtocolMutation({ refetchQueries: ["GetProtocols", "GetPlayableProtocols"] });
  const [update] = useUpdateProtocolMutation({ refetchQueries: ["GetProtocols", "GetProtocol", "GetPlayableProtocols"] });
  const [saving, setSaving] = useState(false);
  const { openDialog } = useDialog();
  const watched = useWatch({ control: form.control, name: "roles" });
  const listed = roles.fields.map((field, index) => ({ id: field.id, index, direction: watched?.[index]?.direction ?? field.direction }));
  const side = (direction: RoleDirection) => listed.filter((row) => row.direction === direction);
  const addParticipant = (direction: RoleDirection) =>
    openDialog("addparticipant", { direction, taken: form.getValues("roles").map((row) => row.key), onAdd: (row) => roles.append(row) });

  // "@" in the steps: the participants to name, and the wizard for a new one, named where the "@" was.
  const { append } = roles;
  const propose = useCallback(
    (draft: ParticipantDraft, onAdded: (key: string) => void) =>
      openDialog("addparticipant", {
        direction: draft.tags?.length || draft.category === KindCategory.Reagent ? RoleDirection.Applied : RoleDirection.ActedOn,
        taken: form.getValues("roles").map((row) => row.key),
        draft,
        onAdd: (row) => {
          append(row);
          onAdded(row.key);
        },
      }),
    [openDialog, form, append],
  );
  const mentionHost = useMemo(() => ({ roles: mentionedFromRows(watched ?? []), propose }), [watched, propose]);

  // What the steps name, for "not mentioned in the steps"; only once they name anyone.
  const [mentioned, setMentioned] = useState<ReadonlySet<string>>(() => mentionedKeys(documentOf(protocol) ?? []));
  const onSteps = useCallback((value: readonly unknown[]) => {
    const next = mentionedKeys(value);
    setMentioned((before) => (sameKeys(before, next) ? before : next));
  }, []);

  // A participant renamed keeps its mentions: they follow its key.
  const keysByField = useRef(new Map<string, string>());
  useEffect(() => {
    roles.fields.forEach((field, index) => {
      const key = watched?.[index]?.key ?? field.key;
      if (!key) return;
      const before = keysByField.current.get(field.id);
      if (before && before !== key && editorRef.current) renameMentions(editorRef.current, before, key);
      keysByField.current.set(field.id, key);
    });
  }, [watched, roles.fields]);

  const save = form.handleSubmit(async (values) => {
    if (!values.name.trim()) {
      form.setError("name", { message: "Give it a name" });
      return;
    }
    const fields = {
      name: values.name.trim(),
      document: documentToSend(editorRef.current) ?? undefined,
      roles: rolesOf(values.roles),
      parameters: declarationsOf(values.parameters),
    };
    setSaving(true);
    try {
      const saved = protocol
        ? (await update({ variables: { input: { id: protocol.id, ...fields, document: fields.document ?? [], change: values.change || undefined } } })).data?.updateProtocol
        : (await create({ variables: { input: fields } })).data?.createProtocol;
      if (saved) onSaved(saved);
    } catch (error) {
      reportError(error, "Couldn't save the protocol");
    } finally {
      setSaving(false);
    }
  });

  return (
    <Form {...form}>
      <form id={PROTOCOL_FORM} onSubmit={save} className="grid gap-6">
        <div className="max-w-xl">
          <StringField name="name" label="Name" placeholder="AAV injection" />
        </div>
        <Panel title="Steps">
          <RoleMentionProvider value={mentionHost}>
            <ProcedureEditor key={protocol?.id ?? "new"} initial={documentOf(protocol)} media={protocol?.media} editorRef={editorRef} onValueChange={onSteps} />
          </RoleMentionProvider>
        </Panel>
        <MentionedContext.Provider value={mentioned.size > 0 ? mentioned : null}>
        <Panel title="Participants" count={roles.fields.length}>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="grid content-start gap-4">
              <Side
                title="What it is done to"
                direction={RoleDirection.ActedOn}
                empty="Nothing yet: the animal, the slice, the culture."
                add="Add what it is done to"
                rows={side(RoleDirection.ActedOn)}
                onAdd={addParticipant}
                onRemove={roles.remove}
              />
              <Side
                title="What is applied"
                direction={RoleDirection.Applied}
                empty="Nothing named: an antibody, a virus, a fixative."
                add="Add what is applied"
                rows={side(RoleDirection.Applied)}
                onAdd={addParticipant}
                onRemove={roles.remove}
              />
            </div>
            <ArrowRight className="mt-8 hidden size-5 text-muted-foreground lg:block" />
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
            Name one in the steps with @ (“add the @antibody”), or here. Reagents can always be added when an event is recorded; name one only when the protocol calls for it.
          </p>
        </Panel>
        </MentionedContext.Provider>
        <Panel title="Noted for each event">
          <ParameterDeclarations name="parameters" empty="Nothing yet: a temperature, a duration." placeholder="duration" />
        </Panel>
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
      </form>
    </Form>
  );
};
