import { ErrorNote } from '@/core/ui/error-note'
import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
import { toast } from '@/core/notify'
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
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import {
  type DetailEventFragment,
  type ParameterFragment,
  type ParticipantKindFragment,
  type ProtocolVersionSpecFragment,
  useGetEventQuery,
  useGetProtocolQuery,
  useParticipantsByIdQuery,
  useRecordEventMutation,
  useUpdateEventMutation
} from '../../api/graphql'
import { documentOf, ProcedureView } from '../../components/entity/ProtocolDocument'
import { askedOf } from '../../components/protocol/asked'
import { type Known, ParticipantPicker } from '../../components/protocol/ParticipantPicker'
import { endsEarly, thisMinute } from '../../components/protocol/eventTime'
import { EventTimeLine } from '../../components/protocol/EventTimeLine'
import { mentionedFromParameters } from '../../components/protocol/parameterMentions'
import {
  openRoles,
  type ParticipantRow,
  participantsOf,
  type Prefill,
  prefilledRows,
  stepsToFill,
  withPick,
  withUnknown
} from '../../components/protocol/recordRows'
import { mentionedFromProtocol } from '../../components/protocol/roleMentions'
import { ParameterFields, parameterValues, type RawValue, rawValues } from './parameterFields'

type Values = {
  start?: Date
  end?: Date
  note: string
  parameters: RawValue[]
  participants: ParticipantRow[]
}

const valuesOf = (
  protocol: ProtocolVersionSpecFragment,
  event?: DetailEventFragment | null,
  prefill?: readonly Prefill[],
  note?: string
): Values => {
  if (!event) {
    return {
      start: thisMinute(),
      note: note ?? '',
      parameters: [],
      participants: prefilledRows(protocol.roles, prefill)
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
      kind: participant.entity ? undefined : participant.kind.id,
      parameters: rawValues(
        protocol.roles.find((role) => role.key === participant.role)?.parameters ?? [],
        participant.parameters
      )
    }))
  }
}

/** What is typed so far, for the text to read: a value that does not parse yet is left out, not thrown. */
const readableValues = (specs: readonly ParameterFragment[], raw: readonly RawValue[] = []) =>
  Object.assign(
    {},
    ...specs.map((spec, index) => {
      try {
        return parameterValues([spec], [raw[index]])
      } catch {
        return {}
      }
    })
  ) as Record<string, unknown>

const SpecsContext = createContext<readonly ParameterFragment[]>([])

/** What a value's chip opens: its one field, at its place among the protocol's. */
const FillParameter = ({ itemKey }: { itemKey: string }) => (
  <ParameterFields name="parameters" specs={useContext(SpecsContext)} only={(spec) => spec.key === itemKey} />
)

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
  const [rows, noted, start, end] = useWatch({ control: form.control, name: ['participants', 'parameters', 'start', 'end'] })
  const prefillKey = JSON.stringify(prefill ?? [])
  const prefillRole = prefill?.[0]?.role
  // Only what the steps name: participants (@) and values (#). An edited event's participants
  // in the rest stay in the form unseen, sent again as they were.
  const asked = useMemo(() => askedOf(protocol, prefillRole), [protocol, prefillRole])
  useEffect(
    () => form.reset(valuesOf(protocol, editing, JSON.parse(prefillKey) as Prefill[], note)),
    [protocol, editing, prefillKey, note, form]
  )

  // The text to fill in: the steps this version was written with, everything asked for named in it.
  const steps = useMemo(() => stepsToFill(documentOf(protocol), asked), [protocol, asked])

  // Everyone picked, by id, for the text to call by name: the event's own, those opened with, those picked here.
  const [seen, setSeen] = useState<ReadonlyMap<string, Known>>(new Map())
  const [seenKinds, setSeenKinds] = useState<ReadonlyMap<string, ParticipantKindFragment>>(new Map())
  const kinds = useMemo(
    () =>
      new Map<string, ParticipantKindFragment>([
        ...(editing?.participants ?? []).map((p): [string, ParticipantKindFragment] => [p.kind.id, p.kind]),
        ...seenKinds
      ]),
    [editing, seenKinds]
  )
  const opened = useMemo(() => (JSON.parse(prefillKey) as Prefill[]).map((p) => p.entity), [prefillKey])
  const { data: named } = useParticipantsByIdQuery({ variables: { ids: opened }, skip: opened.length === 0 })
  const known = useMemo(
    () =>
      new Map<string, Known>([
        ...(editing?.participants ?? []).flatMap((p): [string, Known][] => (p.entity ? [[p.entity.id, p.entity]] : [])),
        ...(named?.entities ?? []).map((entity): [string, Known] => [entity.id, entity]),
        ...seen
      ]),
    [editing, named, seen]
  )
  const roles = useMemo(
    () =>
      mentionedFromProtocol(
        protocol.roles,
        rows.map((row, index) => ({
          id: `${index}`,
          role: row.role,
          kind: { label: kinds.get(row.kind ?? '')?.label ?? row.role },
          entity: row.mode === 'unknown'
            ? null
            : row.mode === 'existing'
              ? { id: row.entity ?? '', name: known.get(row.entity ?? '')?.name ?? '…' }
              : { id: `new:${index}`, name: row.name?.trim() || `new ${row.role}` }
        }))
      ),
    [protocol.roles, rows, known, kinds]
  )
  const values = useMemo(
    () => mentionedFromParameters(protocol.parameters, readableValues(protocol.parameters, noted)),
    [protocol.parameters, noted]
  )
  const [filling, setFilling] = useState<string | null>(null)
  const role = protocol.roles.find((r) => r.key === filling)
  const setRows = (next: ParticipantRow[]) => form.setValue('participants', next, { shouldDirty: true })
  // One is all it takes, and nothing is noted of it: done.
  const closeIfDone = (of: { max?: number | null; parameters: readonly unknown[] }) => {
    if (of.max === 1 && of.parameters.length === 0) setFilling(null)
  }
  const missing = openRoles(asked.roles, rows)
  // The picker lies over the page this dialog lies over, not over the whole window.
  const body = useRef<HTMLDivElement>(null)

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
      if (endsEarly(values)) throw new Error('It ends before it starts')
      const parameters = parameterValues(protocol.parameters, values.parameters)
      const fields = {
        start: values.start?.toISOString() ?? null,
        // null, not undefined: an edit keeps what it leaves out, so a cleared field says so.
        end: values.end?.toISOString() ?? null,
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
        <DialogBody ref={body} className="gap-3">
          <EventTimeLine
            time={{ start, end }}
            onChange={(time) => {
              form.setValue('start', time.start, { shouldDirty: true })
              form.setValue('end', time.end, { shouldDirty: true })
            }}
            className="text-[1.05rem]"
          />
          {steps.length > 0 && (
            <SpecsContext.Provider value={protocol.parameters}>
              <ProcedureView
                value={steps}
                media={protocol.media}
                roles={roles}
                parameters={values}
                onFillRole={setFilling}
                FillParameter={FillParameter}
                className="text-[1.05rem] [&_li]:my-1"
              />
            </SpecsContext.Provider>
          )}
          <div className="border-t border-border/60 pt-4">
            <StringField name="note" label="Note" />
          </div>
        </DialogBody>
        <DialogFooter className="items-center">
          {missing.length > 0 && (
            <span className="mr-auto text-xs text-muted-foreground">
              Still to pick: {missing.map((r) => r.key).join(', ')}
            </span>
          )}
          <Button type="submit" disabled={submitting}>
            {editing ? 'Save' : 'Record'}
          </Button>
        </DialogFooter>
      </DialogForm>
      {role && (
        <ParticipantPicker
          key={role.key}
          role={role}
          rows={rows}
          known={known}
          kinds={kinds}
          mayBeUnknown={mayBeUnknown.has(role.key)}
          container={body.current?.closest<HTMLElement>('[data-slot=page-dialog-host]')}
          onPick={(option) => {
            setSeen((before) => new Map(before).set(option.id, option))
            const next = withPick(rows, role, { entity: option.id, of: option.kind?.id })
            setRows(next)
            if (next.some((row) => row.entity === option.id)) closeIfDone(role)
          }}
          onMake={(kind, name) => {
            setSeenKinds((before) => new Map(before).set(kind.id, kind))
            setRows(withPick(rows, role, { kind: kind.id, name }))
          }}
          onUnknown={(kind, index) => {
            setSeenKinds((before) => new Map(before).set(kind.id, kind))
            setRows(index === undefined ? withPick(rows, role, { unknown: kind.id }) : withUnknown(rows, index, kind.id))
            closeIfDone(role)
          }}
          onRemove={(index) => setRows(rows.filter((_, other) => other !== index))}
          onClose={() => setFilling(null)}
        />
      )}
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
