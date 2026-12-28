import { useDialog } from '@/core/dialogs/registry'
import { Sidebars } from '@/core/layout/Sidebars'
import { MikroEntity, MikroProtocol, MikroEvent } from '@/core/linkers'
import { Button } from '@/core/ui/button'
import { useMemo } from 'react'
import {
  type DetailEventFragment,
  type EventParticipantFragment,
  type ParameterFragment,
  type ProtocolRoleFragment,
  RoleDirection
} from '../api/graphql'
import { dayLabel } from '../components/entity/entityFacts'
import { ParticipantName } from '../components/entity/ParticipantName'
import { EventHistory } from '../components/entity/EventHistory'
import { documentOf, hasSteps, ProcedureView, ProtocolSheet } from '../components/entity/ProtocolDocument'
import { mentionedFromProtocol, PARTICIPATION } from '../components/protocol/roleMentions'
import { mentionedFromParameters } from '../components/protocol/parameterMentions'
import { KindTile } from '../components/entity/kindIcons'
import { InfoRail } from '../components/knowledge/InfoRail'
import { PageBody } from '../components/knowledge/ObjectHeader'
import {
  None,
  Panel,
  PropertyGrid,
  When,
  who
} from '../components/knowledge/parts'
import { type Column, RegistryTable } from '../components/knowledge/RegistryTable'
import { KindChip } from '../components/knowledge/tables'
import { MIKRO_HELP } from '../help'

const valueOf = (values: unknown, key: string) => {
  const value = (values as Record<string, unknown> | null | undefined)?.[key]
  return value === undefined || value === null ? undefined : String(value)
}

const headerOf = (spec: ParameterFragment) =>
  spec.unit ? `${spec.key} (${spec.unit})` : spec.key

/** How long it took, when it had an end. */
const duration = (start?: string | null, end?: string | null) => {
  if (!start || !end) return null
  const minutes = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60_000)
  if (minutes < 120) return `${minutes} min`
  const hours = minutes / 60
  return hours < 48 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} d`
}

/** Who took part, in which role: one column per role parameter (a reagent's volume, its lot). */
const ParticipantTable = ({
  participants,
  specs
}: {
  participants: readonly EventParticipantFragment[]
  specs: readonly ParameterFragment[]
}) => (
  <RegistryTable
    rows={participants}
    rowKey={(row) => row.id}
    empty="No participants."
    columns={[
      {
        key: 'role',
        header: 'Role',
        className: 'w-28',
        cell: (row) => <span className="font-medium">{row.role}</span>
      },
      {
        key: 'entity',
        header: 'Entity',
        cell: (row) => {
          const named = (
            <div className="flex items-center gap-2">
              <KindTile kind={row.kind} size="sm" />
              <ParticipantName participant={row} />
            </div>
          )
          return row.entity ? <MikroEntity.Smart object={row.entity}>{named}</MikroEntity.Smart> : named
        }
      },
      { key: 'kind', header: 'Kind', cell: (row) => <KindChip kind={row.kind} /> },
      ...specs.map(
        (spec): Column<EventParticipantFragment> => ({
          key: `p:${spec.key}`,
          header: headerOf(spec),
          className: 'text-right tabular-nums',
          cell: (row) => valueOf(row.parameters, spec.key) ?? <None />
        })
      )
    ]}
  />
)

/**
 * Who took part, apart by how: what went in (used up), what it went through
 * (done to, carried on), what came out (made). One table each, in the order
 * the event reads; a group with no one in it is left out. Each table has the
 * columns its own roles note.
 */
const ParticipantGroups = ({
  participants,
  roles = []
}: {
  participants: readonly EventParticipantFragment[]
  roles?: readonly ProtocolRoleFragment[]
}) => (
  <>
    {PARTICIPATION.map((way) => {
      const rows = participants.filter((p) => (p.direction ?? RoleDirection.Through) === way.direction)
      if (rows.length === 0) return null
      const specs = [
        ...new Map(
          roles
            .filter((role) => role.direction === way.direction)
            .flatMap((role) => role.parameters)
            .map((spec) => [spec.key, spec])
        ).values()
      ]
      return (
        <Panel key={way.direction} title={way.group} count={rows.length} flush>
          <ParticipantTable participants={rows} specs={specs} />
        </Panel>
      )
    })}
  </>
)

type Followed = NonNullable<DetailEventFragment['protocolVersion']>

/** A procedure: drawn as its protocol is, read as what happened (the entities in place of the roles). */
export const ProcedureEventPage = ({
  event,
  protocol,
  version
}: {
  event: DetailEventFragment
  protocol: NonNullable<DetailEventFragment['protocol']>
  version: Followed
}) => {
  const { openDialog } = useDialog()
  // Titled with what it was called then; a version from before titles gets today's name.
  const followedSteps = useMemo(() => documentOf(version, { name: protocol.name }), [version, protocol.name])
  // The version followed may have had no steps written yet (they came in a later
  // save): then the protocol's text as it reads now, its participants and values
  // still filled from this event, so the page tells what was done.
  const written = hasSteps(followedSteps) ? version : protocol.version
  const steps = useMemo(
    () => (written === version ? followedSteps : documentOf(written, { name: protocol.name })),
    [written, version, followedSteps, protocol.name]
  )
  const mentioned = useMemo(() => mentionedFromProtocol(written.roles, event.participants), [written.roles, event.participants])
  const noted = useMemo(() => mentionedFromParameters(written.parameters, event.parameters), [written.parameters, event.parameters])
  const title = `${protocol.name}, ${dayLabel(event.start)}`

  return (
    <MikroEvent.ModelPage
      object={{ ...event, name: title }}
      title={title}
      help={MIKRO_HELP.event}
      crumbs={{ [event.id]: title }}
      trail={[{ to: MikroProtocol.linkBuilder(protocol.id), label: protocol.name }]}
      actions={<MikroEvent.Actions object={event} />}
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={title}
            description={event.note}
            rows={[
              [
                'Protocol',
                <MikroProtocol.DetailLink
                  key="protocol"
                  object={protocol}
                  className="text-foreground hover:underline"
                >
                  {protocol.name}
                </MikroProtocol.DetailLink>
              ],
              [
                'Version followed',
                `v${version.number}${version.number !== protocol.version.number ? ` (now v${protocol.version.number})` : ''}`
              ],
              // The text shown is the current one when the version followed had no steps written.
              ['Steps shown', written !== version && `as written in v${written.number}: v${version.number} had none`],
              ['Start', <When key="start" at={event.start} time />],
              ['End', event.end && <When key="end" at={event.end} time />],
              ['Took', duration(event.start, event.end)],
              ['Revision', event.revision],
              [
                'Recorded',
                <span key="recorded">
                  <When at={event.createdAt} />
                  {event.creator && <> by {who(event.creator)}</>}
                </span>
              ]
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="EventDetail"
      pageActions={
        // Blind to what it used: an edit could not keep what this user cannot see.
        event.withheld ? undefined : (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openDialog('recordevent', { protocol: protocol.id, event: event.id }, { size: 'large' })
              }
            >
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openDialog(
                  'changeeventtime',
                  // Among the events of the first who is known.
                  { event: event.id, revision: event.revision, start: event.start, end: event.end, entity: event.participants.find((p) => p.entity)?.entity?.id }
                )
              }
            >
              Change time
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDialog('deleteevent', { event: event.id }, { size: 'small' })}
            >
              Delete
            </Button>
          </>
        )
      }
    >
      <PageBody>
        {/* Drawn as the protocol is: its name the title, the steps it followed under it, read as what happened (the entities in place of the roles). */}
        <ProtocolSheet>
          <ProcedureView
            value={steps}
            media={written.media}
            roles={mentioned}
            parameters={noted}
            titled
            className="text-[1.05rem] [&_li]:my-1"
          />
          <ParticipantGroups participants={event.participants} roles={written.roles} />
          {version.parameters.length > 0 && (
            <Panel title="Parameters">
              <PropertyGrid
                columns={3}
                rows={version.parameters.map((spec): [string, React.ReactNode] => [
                  headerOf(spec),
                  valueOf(event.parameters, spec.key) ?? <None key={spec.key} />
                ])}
              />
            </Panel>
          )}
          <EventHistory versions={event.versions} participants={event.participantChanges} />
        </ProtocolSheet>
      </PageBody>
    </MikroEvent.ModelPage>
  )
}

export { ParticipantGroups, ParticipantTable }
