import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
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
import { useEffect, useMemo } from 'react'
import { askedOf } from '../../components/protocol/asked'
import { useFieldArray, useForm, useFormContext, useWatch } from 'react-hook-form'
import {
  type DetailProtocolEventFragment,
  type ProtocolVersionSpecFragment,
  type ParticipantInput,
  type ProtocolRoleFragment,
  RoleDirection,
  useEntityOptionsLazyQuery,
  useGetProtocolEventQuery,
  useGetProtocolQuery,
  useRecordProtocolEventMutation,
  useUpdateProtocolEventMutation
} from '../../api/graphql'
import { useEntityPicker } from '../../components/entity/pickers'
import { KindRefField } from '../../components/entity/ReagentFields'
import { roleCount, roleIcon } from '../../components/entity/roles'
import { ParameterFields, parameterValues, type RawValue, rawValues } from './parameterFields'

type Row = {
  role: string
  mode: 'existing' | 'new'
  entity?: string
  name?: string
  /** A new entity's kind (its id). */
  kind?: string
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

const blankRow = (role: ProtocolRoleFragment): Row => ({
  role: role.key,
  mode: role.direction === RoleDirection.Out ? 'new' : 'existing',
  kind: role.kinds.length === 1 ? role.kinds[0]!.id : undefined,
  parameters: []
})

/** What each participant in this role carries. */
const specsOf = (protocol: ProtocolVersionSpecFragment, role: string) =>
  protocol.roles.find((r) => r.key === role)?.parameters ?? []

/** Who is already known to take part: an entity the form was opened from, in its role. */
type Prefill = { entity: string; role: string }

/** One blank row per role it needs (the reagents start empty), the prefilled entity in its role's first. */
const freshRows = (protocol: ProtocolVersionSpecFragment, prefill?: Prefill): Row[] => {
  const rows = protocol.roles.flatMap((role) =>
    Array.from({ length: role.implicit ? 0 : Math.max(role.min, 1) }, () => blankRow(role))
  )
  if (!prefill) return rows
  const slot = rows.find((row) => row.role === prefill.role && !row.entity)
  if (slot) {
    slot.entity = prefill.entity
    slot.mode = 'existing'
    return rows
  }
  const role = protocol.roles.find((r) => r.key === prefill.role)
  return role ? [...rows, { ...blankRow(role), mode: 'existing', entity: prefill.entity }] : rows
}

const valuesOf = (
  protocol: ProtocolVersionSpecFragment,
  event?: DetailProtocolEventFragment | null,
  prefill?: Prefill
): Values => {
  if (!event) {
    return {
      start: new Date(),
      note: '',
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
      mode: 'existing',
      entity: participant.entity.id,
      parameters: rawValues(specsOf(protocol, participant.role), participant.parameters)
    }))
  }
}

const ParticipantRow = ({
  index,
  role,
  onRemove
}: {
  index: number
  role: ProtocolRoleFragment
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
    role.kinds.length === 1 && !role.categories.length && !role.tags.length ? role.kinds[0]!.id : kind,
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
                <KindRefField name={`participants.${index}.kind`} label="Kind" placeholder="Slice" />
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
    .filter((row) => (row.mode === 'existing' ? row.entity : row.name?.trim()))
    .map((row) => {
      const parameters = parameterValues(specsOf(protocol, row.role), row.parameters)
      const own = Object.keys(parameters).length ? { parameters } : {}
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
  editing,
  prefill
}: {
  protocolId: string
  protocol: ProtocolVersionSpecFragment
  editing?: DetailProtocolEventFragment | null
  prefill?: Prefill
}) => {
  const form = useForm<Values>({ defaultValues: valuesOf(protocol, editing, prefill) })
  const rows = useFieldArray({ control: form.control, name: 'participants' })
  const prefillEntity = prefill?.entity
  const prefillRole = prefill?.role
  // Only what the steps name: participants (@) and values (#). Rows of the rest stay in the
  // form unseen: blank ones are dropped, an edited event's are sent again as they were.
  const asked = useMemo(() => askedOf(protocol, prefillRole), [protocol, prefillRole])
  const askedValues = useMemo(() => new Set(asked.parameters.map((p) => p.key)), [asked])
  useEffect(
    () =>
      form.reset(
        valuesOf(
          protocol,
          editing,
          prefillEntity && prefillRole ? { entity: prefillEntity, role: prefillRole } : undefined
        )
      ),
    [protocol, editing, prefillEntity, prefillRole, form]
  )

  const [record] = useRecordProtocolEventMutation({
    refetchQueries: ['GetProtocolEvents', 'GetEntity', 'GetProtocolEvent']
  })
  const [update] = useUpdateProtocolEventMutation({
    refetchQueries: ['GetProtocolEvents', 'GetEntity', 'GetProtocolEvent']
  })
  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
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
      return record({ variables: { input: { protocol: protocolId, ...fields } } })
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
                      : `${role.direction === RoleDirection.Out ? 'made by the event' : role.direction === RoleDirection.Applied ? 'applied' : 'taking part'} · ${roleCount(role)}`}
                  </span>
                </legend>
                {indices.map(({ field, index }) => (
                  <ParticipantRow
                    key={field.id}
                    index={index}
                    role={role}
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

/** Record one event of a protocol, or edit one (`event`); `entity` takes part in `role`. */
export const RecordEventForm = ({
  protocol,
  event,
  entity,
  role
}: {
  protocol: string
  event?: string
  entity?: string
  role?: string
}) => {
  const protocolQuery = useGetProtocolQuery({ variables: { id: protocol } })
  const eventQuery = useGetProtocolEventQuery({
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
  return (
    <EventForm
      protocolId={protocol}
      protocol={
        eventQuery.data?.protocolEvent.protocolVersion ?? protocolQuery.data.protocol.version
      }
      editing={eventQuery.data?.protocolEvent}
      prefill={entity && role ? { entity, role } : undefined}
    />
  )
}
