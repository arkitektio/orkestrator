import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
import { toast } from '@/core/notify'
import { CreateableSearchField } from '@/core/forms/CreateableSearchField'
import { ChoicesField } from '@/core/forms/ChoicesField'
import { GraphQLSearchField } from '@/core/forms/GraphQLSearchField'
import { DateTimeField } from '@arkitektio/bsx/ports/forms/DateTimeField'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { Button } from '@/core/ui/button'
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle
} from '@/core/ui/dialog'
import { Form } from '@/core/ui/form'
import { ErrorNote } from '@/core/ui/error-note'
import { CalendarClock, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { askedOf } from '../../components/protocol/asked'
import { useFieldArray, useForm, useFormContext, useWatch } from 'react-hook-form'
import {
  type DetailEventFragment,
  type ProtocolVersionSpecFragment,
  type ParticipantInput,
  type ProtocolRoleFragment,
  KindCategory,
  RoleDirection,
  useEntityOptionsLazyQuery,
  useGetEventQuery,
  useGetProtocolQuery,
  useRecordEventMutation,
  useUpdateEventMutation
} from '../../api/graphql'
import { useEntityPicker } from '../../components/entity/pickers'
import { KindRefField } from '../../components/entity/ReagentFields'
import { roleCount, roleIcon } from '../../components/entity/roles'
import { ParameterFields, parameterValues, type RawValue, rawValues } from './parameterFields'

type Row = {
  role: string
  /** Unknown: nobody knows which one it was, only its kind. */
  mode: 'existing' | 'new' | 'unknown'
  /** (editing) The participant it is on the event. */
  participant?: string
  entity?: string
  name?: string
  /** A new entity's kind (its id). */
  kind?: string
  /** An unknown one's kind (its id). */
  unknownKind?: string
  partOf?: string
  parameters: RawValue[]
}
type Values = {
  start?: Date | string
  end?: Date | string
  note: string
  parameters: RawValue[]
  participants: Row[]
}

/** The one kind a role takes, if it takes just one. */
const onlyKindOf = (role: ProtocolRoleFragment) =>
  role.kinds.length === 1 && !role.categories.length && !role.tags.length ? role.kinds[0] : undefined

const blankRow = (role: ProtocolRoleFragment): Row => ({
  role: role.key,
  mode: role.direction === RoleDirection.Out ? 'new' : 'existing',
  kind: role.kinds.length === 1 ? role.kinds[0]!.id : undefined,
  unknownKind: onlyKindOf(role)?.id,
  parameters: []
})

/** What each participant in this role carries. */
const specsOf = (protocol: ProtocolVersionSpecFragment, role: string) =>
  protocol.roles.find((r) => r.key === role)?.parameters ?? []

/** Who is already known to take part: an entity the form was opened from (or a task named), in its role. */
type Prefill = { entity: string; role: string }

/** One blank row per role it needs (the reagents start empty), each prefilled entity in its role's next free row. */
const freshRows = (protocol: ProtocolVersionSpecFragment, prefill: readonly Prefill[] = []): Row[] => {
  const rows = protocol.roles.flatMap((role) =>
    Array.from({ length: role.implicit ? 0 : Math.max(role.min, 1) }, () => blankRow(role))
  )
  for (const known of prefill) {
    const slot = rows.find((row) => row.role === known.role && !row.entity)
    if (slot) {
      slot.entity = known.entity
      slot.mode = 'existing'
      continue
    }
    const role = protocol.roles.find((r) => r.key === known.role)
    if (role) rows.push({ ...blankRow(role), mode: 'existing', entity: known.entity })
  }
  return rows
}

const valuesOf = (
  protocol: ProtocolVersionSpecFragment,
  event?: DetailEventFragment | null,
  prefill?: readonly Prefill[],
  note?: string
): Values => {
  if (!event) {
    return {
      start: new Date(),
      note: note ?? '',
      parameters: [],
      participants: freshRows(protocol, prefill)
    }
  }
  return {
    start: event.start ? new Date(event.start) : undefined,
    end: event.end ? new Date(event.end) : undefined,
    note: event.note ?? '',
    parameters: rawValues(protocol.parameters, event.parameters),
    participants: event.participants.map((participant) => ({
      role: participant.role,
      mode: participant.entity ? 'existing' : 'unknown',
      participant: participant.id,
      entity: participant.entity?.id,
      unknownKind: participant.kind.id,
      parameters: rawValues(specsOf(protocol, participant.role), participant.parameters)
    }))
  }
}

const ParticipantRow = ({
  index,
  role,
  mayBeUnknown,
  onRemove
}: {
  index: number
  role: ProtocolRoleFragment
  mayBeUnknown: boolean
  onRemove: () => void
}) => {
  const form = useFormContext<Values>()
  const mode = useWatch({ control: form.control, name: `participants.${index}.mode` })
  const kind = useWatch({ control: form.control, name: `participants.${index}.kind` })
  // Scoped to the one kind, to the categories of a role that lists no kinds, or (a role taking a tag) to all it admits.
  const admits = useMemo(
    () =>
      role.tags.length
        ? { kinds: role.kinds.map((k) => k.id), categories: role.categories, tags: role.tags }
        : undefined,
    [role]
  )
  const entities = useEntityPicker(
    onlyKindOf(role)?.id ?? kind,
    undefined,
    role.kinds.length ? undefined : role.categories,
    admits
  )
  const [searchEntities] = useEntityOptionsLazyQuery()
  const isOut = role.direction === RoleDirection.Out

  return (
    <div
      className={
        role.parameters.length > 0
          ? 'grid gap-2 rounded-md border border-border/60 p-2'
          : 'grid gap-2'
      }
    >
      <div className="flex items-end gap-2">
        {mode === 'existing' ? (
          <div className="flex-1">
            <CreateableSearchField
              name={`participants.${index}.entity`}
              label={
                [
                  ...role.kinds.map((k) => k.label),
                  ...role.categories.map((c) => `any ${c.toLowerCase()}`),
                  ...role.tags.map((t) => `any ${t}`)
                ].join(
                  ' or '
                ) || 'Entity'
              }
              search={entities.search}
              create={entities.create}
            />
          </div>
        ) : mode === 'unknown' ? (
          <div className="flex-1">
            {onlyKindOf(role) ? (
              <p className="py-2 text-sm italic text-muted-foreground">Unknown {onlyKindOf(role)!.label}</p>
            ) : role.kinds.length > 0 && !role.categories.length && !role.tags.length ? (
              <ChoicesField
                name={`participants.${index}.unknownKind`}
                label="Not known which. What was it?"
                options={role.kinds.map((k) => ({ label: k.label, value: k.id }))}
              />
            ) : (
              <KindRefField
                name={`participants.${index}.unknownKind`}
                label="Not known which. What was it?"
                category={role.categories[0] ?? (role.direction === RoleDirection.In ? KindCategory.Reagent : KindCategory.Specimen)}
              />
            )}
          </div>
        ) : (
          <>
            <div className="flex-1">
              <StringField
                name={`participants.${index}.name`}
                label="New entity"
                placeholder="Slice 3"
              />
            </div>
            {role.kinds.length !== 1 &&
              (role.kinds.length > 1 ? (
                <ChoicesField
                  name={`participants.${index}.kind`}
                  label="Kind"
                  options={role.kinds.map((k) => ({ label: k.label, value: k.id }))}
                />
              ) : (
                <KindRefField name={`participants.${index}.kind`} label="Kind" placeholder="Slice" category={role.categories.length === 1 ? role.categories[0]! : KindCategory.Specimen} />
              ))}
            <div className="flex-1">
              <GraphQLSearchField
                name={`participants.${index}.partOf`}
                label="Part of"
                searchQuery={searchEntities}
              />
            </div>
          </>
        )}
        {isOut && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={mode === 'new' ? 'Pick one that exists instead' : 'Make a new one instead'}
            aria-label={mode === 'new' ? 'Pick one that exists instead' : 'Make a new one instead'}
            onClick={() =>
              form.setValue(`participants.${index}.mode`, mode === 'new' ? 'existing' : 'new')
            }
          >
            {mode === 'new' ? <Search className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </Button>
        )}
        {(mayBeUnknown || mode === 'unknown') && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => form.setValue(`participants.${index}.mode`, mode === 'unknown' ? 'existing' : 'unknown', { shouldDirty: true })}
          >
            {mode === 'unknown' ? 'Known' : 'Not known'}
          </Button>
        )}
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove">
          <X className="h-4 w-4" />
        </Button>
      </div>
      {role.parameters.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <ParameterFields name={`participants.${index}.parameters`} specs={role.parameters} />
        </div>
      )}
    </div>
  )
}

/** Rows left blank are dropped: an optional role stays empty, and the server counts each role against its min. */
const participantsOf = (protocol: ProtocolVersionSpecFragment, rows: Row[]): ParticipantInput[] =>
  rows
    .filter((row) => (row.mode === 'existing' ? row.entity : row.mode === 'unknown' || row.name?.trim()))
    .map((row) => {
      const parameters = parameterValues(specsOf(protocol, row.role), row.parameters)
      const own = {
        ...(row.participant ? { id: row.participant } : {}),
        ...(Object.keys(parameters).length ? { parameters } : {})
      }
      if (row.mode === 'unknown') {
        if (!row.unknownKind) throw new Error(`Say what kind the unknown ${row.role} was`)
        return { role: row.role, kind: row.unknownKind, ...own }
      }
      if (row.mode === 'existing') return { role: row.role, entity: row.entity, ...own }
      if (!row.kind) throw new Error(`Say what kind the new ${row.role} is`)
      return {
        role: row.role,
        name: row.name?.trim(),
        kind: row.kind,
        partOf: row.partOf || undefined,
        ...own
      }
    })

/** `protocol` is the version the form follows: the current one, or for an edit the one the event pinned. */
const EventForm = ({
  protocolId,
  protocol,
  mayBeUnknown,
  editing,
  prefill,
  note,
  task,
  plan
}: {
  protocolId: string
  protocol: ProtocolVersionSpecFragment
  /** The roles an unknown one can fill. */
  mayBeUnknown: ReadonlySet<string>
  editing?: DetailEventFragment | null
  prefill?: readonly Prefill[]
  note?: string
  task?: RecordForTask
  /** The plan it does: recording it sets the plan done. */
  plan?: string
}) => {
  const form = useForm<Values>({ defaultValues: valuesOf(protocol, editing, prefill, note) })
  const rows = useFieldArray({ control: form.control, name: 'participants' })
  const prefillKey = JSON.stringify(prefill ?? [])
  const prefillRole = prefill?.[0]?.role
  // Only what the steps name: participants (@) and values (#). Rows of the rest stay in the
  // form unseen: blank ones are dropped, an edited event's are sent again as they were.
  const asked = useMemo(() => askedOf(protocol, prefillRole), [protocol, prefillRole])
  const askedValues = useMemo(() => new Set(asked.parameters.map((p) => p.key)), [asked])
  useEffect(
    () => form.reset(valuesOf(protocol, editing, JSON.parse(prefillKey) as Prefill[], note)),
    [protocol, editing, prefillKey, note, form]
  )

  const [record] = useRecordEventMutation({
    refetchQueries: ['GetEvents', 'GetEntity', 'GetEvent', 'GetPlannedEvents', 'GetPlannedEvent', 'GetSetupSchedule']
  })
  const [update] = useUpdateEventMutation({
    refetchQueries: ['GetEvents', 'GetEntity', 'GetEvent']
  })
  // Recorded for a task whose finishing failed: a retry finishes it, never records twice.
  const recorded = useRef<string | undefined>(undefined)
  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      if (recorded.current && task) return task.onRecorded(recorded.current)
      const parameters = parameterValues(protocol.parameters, values.parameters)
      const fields = {
        start: values.start ? new Date(values.start).toISOString() : null,
        // null, not undefined: an edit keeps what it leaves out, so a cleared field says so.
        end: values.end ? new Date(values.end).toISOString() : null,
        note: values.note || null,
        parameters: Object.keys(parameters).length ? parameters : null,
        participants: participantsOf(protocol, values.participants)
      }
      if (editing) {
        return update({ variables: { input: { id: editing.id, revision: editing.revision, ...fields } } })
      }
      const variables = { input: { protocol: protocolId, ...(plan ? { plan } : {}), ...fields } }
      // Done for a task: the event says so (mikro stamps the task it was made through). A token
      // mikro will not take never stops the record: it goes without the stamp, and says so.
      const headers = task ? await task.headers().catch(() => ({})) : {}
      const result = await record({ context: { headers }, variables }).catch(async (error: unknown) => {
        if (!Object.keys(headers).length || !/provenance/i.test(String(error))) throw error
        toast.warning('Recorded without linking it to the task: mikro did not accept its token')
        return record({ variables })
      })
      const event = result.data?.recordEvent.id
      if (task && event) {
        recorded.current = event
        await task.onRecorded(event)
      }
      return result
    },
    { errorTitle: "Couldn't record the event" }
  )

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>
            {editing ? `Edit ${protocol.name}` : `Record ${protocol.name}`}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? 'Saved over the event; its history keeps what it was.'
              : 'One time this protocol was done: when, to whom, with what.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-5">
          <fieldset className="grid gap-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <CalendarClock className="size-4 text-muted-foreground" /> When
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <DateTimeField name="start" label="Start" description="Empty: unknown." />
              <DateTimeField name="end" label="End" description="Leave empty for a moment in time." />
            </div>
          </fieldset>
          {asked.roles.map((role) => {
            const indices = rows.fields
              .map((field, index) => ({ field, index }))
              .filter(({ field }) => field.role === role.key)
            const full = role.max != null && indices.length >= role.max
            const RoleIcon = roleIcon(role)
            return (
              <fieldset key={role.key} className="grid gap-2">
                <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <RoleIcon className="size-4 text-muted-foreground" />
                  <span className="first-letter:uppercase">{role.implicit ? 'Reagents used' : role.key}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {role.implicit
                      ? 'antibodies, dyes, lots'
                      : `${role.direction === RoleDirection.Out ? 'made by the event' : role.direction === RoleDirection.In ? 'applied' : 'taking part'} · ${roleCount(role)}`}
                  </span>
                </legend>
                {indices.map(({ field, index }) => (
                  <ParticipantRow
                    key={field.id}
                    index={index}
                    role={role}
                    mayBeUnknown={mayBeUnknown.has(role.key)}
                    onRemove={() => rows.remove(index)}
                  />
                ))}
                {!full && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="justify-self-start"
                    onClick={() => rows.append(blankRow(role))}
                  >
                    <Plus className="mr-1 h-3 w-3" /> {role.implicit ? 'Reagent' : role.key}
                  </Button>
                )}
              </fieldset>
            )
          })}
          {asked.parameters.length > 0 && (
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
                <SlidersHorizontal className="size-4 text-muted-foreground" /> Parameters
              </legend>
              <ParameterFields name="parameters" specs={protocol.parameters} only={(spec) => askedValues.has(spec.key)} />
            </fieldset>
          )}
          <StringField name="note" label="Note" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            {editing ? 'Save' : 'Record'}
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}

/** Recording as the work of a task: `headers` carry its token, `onRecorded` finishes it. */
export type RecordForTask = {
  headers: () => Promise<Record<string, string>>
  onRecorded: (event: string) => Promise<unknown>
}

/** Record one event of a protocol, or edit one (`event`); `entity` takes part in `role`, as do `participants`. */
export const RecordEventForm = ({
  protocol,
  event,
  entity,
  role,
  participants,
  note,
  task,
  plan
}: {
  protocol: string
  event?: string
  entity?: string
  role?: string
  participants?: readonly Prefill[]
  note?: string
  task?: RecordForTask
  /** The plan it does (recorded from the calendar). */
  plan?: string
}) => {
  const protocolQuery = useGetProtocolQuery({ variables: { id: protocol } })
  const eventQuery = useGetEventQuery({
    variables: { id: event ?? '' },
    skip: !event
  })
  const error = protocolQuery.error ?? eventQuery.error
  if (error) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Record event</DialogTitle>
        </DialogHeader>
        <ErrorNote error={error} title="Couldn't load the protocol" />
      </>
    )
  }
  if (!protocolQuery.data || (event && !eventQuery.data)) {
    return (
      <DialogHeader>
        <DialogTitle>Record event</DialogTitle>
        <DialogDescription>Loading the protocol…</DialogDescription>
      </DialogHeader>
    )
  }
  const current = protocolQuery.data.protocol.version
  const followed = eventQuery.data?.event.protocolVersion ?? current
  // Somebody unsure only in retrospect: allowing it on the protocol today is enough.
  const mayBeUnknown = new Set(
    [...followed.roles, ...current.roles].flatMap((r) => (r.allowUnknown ? [r.key] : []))
  )
  return (
    <EventForm
      protocolId={protocol}
      protocol={followed}
      mayBeUnknown={mayBeUnknown}
      editing={eventQuery.data?.event}
      prefill={[...(entity && role ? [{ entity, role }] : []), ...(participants ?? [])]}
      note={note}
      task={task}
      plan={plan}
    />
  )
}
