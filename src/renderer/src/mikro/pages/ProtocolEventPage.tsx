import { useDialog } from '@/core/dialogs/registry'
import { asDetailQueryRoute } from '@/core/layout/routes/DetailQueryRoute'
import { Sidebars } from '@/core/layout/Sidebars'
import { MikroEntity, MikroProtocol, MikroProtocolEvent } from '@/core/linkers'
import { Button } from '@/core/ui/button'
import { useMemo } from 'react'
import {
  type EventParticipantFragment,
  type ParameterFragment,
  useGetProtocolEventQuery
} from '../api/graphql'
import { dayLabel } from '../components/entity/entityFacts'
import { documentOf, ProcedureView, ProtocolSheet, VersionNote } from '../components/entity/ProtocolDocument'
import { mentionedFromProtocol } from '../components/protocol/roleMentions'
import { mentionedFromParameters } from '../components/protocol/parameterMentions'
import { KindTile } from '../components/entity/kindIcons'
import { InfoRail } from '../components/knowledge/InfoRail'
import { PageBody } from '../components/knowledge/ObjectHeader'
import {
  None,
  Panel,
  PropertyGrid,
  statusOf,
  StatusChip,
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
const duration = (start: string, end?: string | null) => {
  if (!end) return null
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
        cell: (row) => (
          <MikroEntity.Smart object={row.entity}>
            <div className="flex items-center gap-2">
              <KindTile kind={row.entity.kind} size="sm" />
              <MikroEntity.DetailLink object={row.entity} className="hover:underline">
                {row.entity.name}
              </MikroEntity.DetailLink>
            </div>
          </MikroEntity.Smart>
        )
      },
      { key: 'kind', header: 'Kind', cell: (row) => <KindChip kind={row.entity.kind} /> },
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

export const ProtocolEventPage = asDetailQueryRoute(useGetProtocolEventQuery, ({ data }) => {
  const event = data.protocolEvent
  const { openDialog } = useDialog()
  const { protocol, protocolVersion: version } = event
  const status = statusOf(event)
  const correction = event.supersededBy[0]
  // Titled with what it was called then; a version from before titles gets today's name.
  const steps = useMemo(() => documentOf(version, { name: protocol.name }), [version, protocol.name])
  const mentioned = useMemo(() => mentionedFromProtocol(version.roles, event.participants), [version.roles, event.participants])
  const noted = useMemo(() => mentionedFromParameters(version.parameters, event.parameters), [version.parameters, event.parameters])
  const title = `${protocol.name}, ${dayLabel(event.start)}`

  return (
    <MikroProtocolEvent.ModelPage
      object={{ ...event, name: title }}
      title={title}
      help={MIKRO_HELP.protocolEvent}
      crumbs={{ [event.id]: title }}
      trail={[{ to: MikroProtocol.linkBuilder(protocol.id), label: protocol.name }]}
      actions={<MikroProtocolEvent.Actions object={event} />}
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
              ['Start', <When key="start" at={event.start} time />],
              ['End', event.end && <When key="end" at={event.end} time />],
              ['Took', duration(event.start, event.end)],
              [
                'Corrects',
                event.supersedes && (
                  <MikroProtocolEvent.DetailLink
                    key="supersedes"
                    object={event.supersedes}
                    className="text-foreground hover:underline"
                  >
                    record of {dayLabel(event.supersedes.start)}
                  </MikroProtocolEvent.DetailLink>
                )
              ],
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
      sidebarKey="ProtocolEventDetail"
      pageActions={
        status === 'current' ? (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openDialog(
                  'recordevent',
                  { protocol: protocol.id, supersedes: event.id },
                  { size: 'large' }
                )
              }
            >
              Correct
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openDialog(
                  'changeeventtime',
                  { event: event.id, start: event.start, end: event.end },
                  { size: 'small' }
                )
              }
            >
              Change time
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openDialog(
                  'retractevent',
                  { event: event.id, protocol: protocol.id, start: event.start },
                  { size: 'small' }
                )
              }
            >
              Retract
            </Button>
          </>
        ) : undefined
      }
    >
      <PageBody>
        {/* Drawn as the protocol is: its name the title, the steps it followed under it, read as what happened (the entities in place of the roles). */}
        <ProtocolSheet
          head={
            <>
              <span className="inline-flex items-center gap-1.5">
                <StatusChip status={status} />
                <VersionNote followed={version.number} current={protocol.version.number} />
              </span>
            </>
          }
          meta={
            <>
              Done <When at={event.start} time />
              {event.end && (
                <>
                  {' '}
                  to <When at={event.end} time />
                </>
              )}
            </>
          }
        >
          {status !== 'current' && (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
              {status === 'retraction' && 'This record withdraws the event it supersedes.'}
              {correction && (
                <>
                  {correction.retracts ? 'This event was retracted.' : 'This record was corrected.'}{' '}
                  <MikroProtocolEvent.DetailLink
                    object={correction}
                    className="font-medium underline"
                  >
                    See the newer record
                  </MikroProtocolEvent.DetailLink>
                </>
              )}
            </div>
          )}
          <ProcedureView
            value={steps}
            media={version.media}
            roles={mentioned}
            parameters={noted}
            titled
            className="text-[1.05rem] [&_li]:my-1"
          />
          {!event.retracts && (
            <Panel title="Participants" count={event.participants.length} flush>
              <ParticipantTable
                participants={event.participants}
                specs={[
                  ...new Map(
                    version.roles.flatMap((r) => r.parameters).map((p) => [p.key, p])
                  ).values()
                ]}
              />
            </Panel>
          )}
          {version.parameters.length > 0 && !event.retracts && (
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
        </ProtocolSheet>
      </PageBody>
    </MikroProtocolEvent.ModelPage>
  )
})

export default ProtocolEventPage
