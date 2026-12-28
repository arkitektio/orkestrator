import {
  MikroEntity,
  MikroEntityKind,
  MikroEvent,
  MikroProtocol
} from '@/core/linkers'
import type { ReactNode } from 'react'
import {
  type KindCategory,
  type ListInstanceMentionFragment,
  type ListEventFragment,
  type ParameterFragment,
  type ProtocolRoleFragment
} from '../../api/graphql'
import { CATEGORY_LABEL } from '../entity/categories'
import { DIRECTION_WORD } from '../entity/roles'
import { formatParameters } from '../entity/entityFacts'
import { ParticipantName } from '../entity/ParticipantName'
import { eventName } from '../entity/Measurements'
import { MentionSource } from '../entity/MentionSource'
import { Chip, None, When } from './parts'
import { RegistryTable } from './RegistryTable'
import { featureTag } from '../entity/features'

export const KindChip = ({ kind }: { kind: { id: string; label: string } }) => (
  <MikroEntityKind.DetailLink object={kind}>
    <Chip className="hover:bg-muted">{kind.label}</Chip>
  </MikroEntityKind.DetailLink>
)

/** `Animal or any reagent`: what a role admits. */
export const admits = (role: { kinds: readonly { label: string }[]; categories: readonly KindCategory[] }) =>
  [
    ...role.kinds.map((kind) => kind.label),
    ...role.categories.map((category) => `any ${CATEGORY_LABEL[category].toLowerCase()}`)
  ].join(' or ') || 'any kind'

/** A protocol's runs: when, who in which role, with what, after which version. */
export const EventTable = ({
  rows,
  loading,
  empty = 'No events recorded.',
  showProtocol = false
}: {
  loading?: boolean
  rows: readonly ListEventFragment[] | undefined
  empty?: ReactNode
  showProtocol?: boolean
}) => (
  <RegistryTable
    loading={loading}
    rows={rows && [...rows].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))}
    rowKey={(row) => row.id}
    empty={empty}
    columns={[
      {
        key: 'when',
        header: 'When',
        className: 'w-28',
        cell: (row) => (
          <MikroEvent.Smart object={row}>
            <MikroEvent.DetailLink object={row} className="hover:underline">
              <When at={row.start} />
            </MikroEvent.DetailLink>
          </MikroEvent.Smart>
        )
      },
      ...(showProtocol
        ? [
            {
              key: 'protocol',
              header: 'Protocol',
              cell: (row: ListEventFragment) =>
                row.protocol ? (
                  <MikroProtocol.DetailLink
                    object={row.protocol}
                    className="font-medium hover:underline"
                  >
                    {row.protocol.name}
                  </MikroProtocol.DetailLink>
                ) : (
                  <span className="font-medium">{eventName(row)}</span>
                )
            }
          ]
        : []),
      {
        key: 'participants',
        header: 'Participants',
        cell: (row) => (
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            {row.participants.map((participant) => (
              <span key={participant.id} className="whitespace-nowrap">
                <span className="text-xs text-muted-foreground">{participant.role} </span>
                <ParticipantName participant={participant} />
              </span>
            ))}
          </div>
        )
      },
      {
        key: 'parameters',
        header: 'Parameters',
        cell: (row) =>
          row.withheld ? (
            <span className="text-xs italic text-muted-foreground">
              withheld, you are blind to what was used
            </span>
          ) : (
            formatParameters(row.parameters, row.protocolVersion?.parameters ?? []) || <None />
          )
      },
      {
        key: 'version',
        header: 'Version',
        className: 'w-20',
        cell: (row) => (row.protocolVersion ? <Chip>v{row.protocolVersion.number}</Chip> : <None />)
      }
    ]}
  />
)

/** Data about things: what it is, of what, where, from which measurement, when. */
export const MentionTable = ({
  rows,
  loading,
  empty = 'No data yet.',
  showEntity = true,
  showMeasurement = true
}: {
  loading?: boolean
  rows: readonly ListInstanceMentionFragment[] | undefined
  empty?: ReactNode
  showEntity?: boolean
  showMeasurement?: boolean
}) => (
  <RegistryTable
    loading={loading}
    rows={rows}
    rowKey={(row) => row.id}
    empty={empty}
    columns={[
      { key: 'data', header: 'Data', cell: (row) => <MentionSource source={row} /> },
      {
        key: 'verb',
        header: '',
        className: 'w-20',
        cell: (row) => (
          <span className="text-[0.65rem] uppercase text-muted-foreground">
            {row.verb.toLowerCase()}
          </span>
        )
      },
      ...(showEntity
        ? [
            {
              key: 'entity',
              header: 'Of',
              cell: (row: ListInstanceMentionFragment) => (
                <MikroEntity.DetailLink object={row.entity} className="hover:underline">
                  {row.entity.name}
                </MikroEntity.DetailLink>
              )
            }
          ]
        : []),
      {
        key: 'feature',
        header: 'Feature',
        cell: (row) => featureTag(row.feature) ?? <span className="text-muted-foreground">whole</span>
      },
      ...(showMeasurement
        ? [
            {
              key: 'measurement',
              header: 'Measurement',
              cell: (row: ListInstanceMentionFragment) =>
                row.measurement ? (
                  <MikroEvent.DetailLink
                    object={row.measurement}
                    className="hover:underline"
                  >
                    {eventName(row.measurement)}
                  </MikroEvent.DetailLink>
                ) : (
                  <None />
                )
            }
          ]
        : []),
      {
        key: 'acquired',
        header: 'Acquired',
        className: 'w-28',
        cell: (row) => (row.acquiredAt ? <When at={row.acquiredAt} /> : <None />)
      }
    ]}
  />
)

// --- a protocol's definition ------------------------------------------------------------------

export const RoleTable = ({ roles }: { roles: readonly ProtocolRoleFragment[] }) => (
  <RegistryTable
    rows={roles}
    rowKey={(row) => row.key}
    empty="No roles: events name no participants."
    columns={[
      {
        key: 'key',
        header: 'Role',
        cell: (row) =>
          row.implicit ? (
            <span className="text-muted-foreground" title="Every protocol takes reagents">
              {row.key} <span className="text-xs">(every protocol)</span>
            </span>
          ) : (
            <span className="font-medium">{row.key}</span>
          )
      },
      {
        key: 'admits',
        header: 'Takes',
        cell: (row) => (
          <>
            {admits(row)}
            {row.allowUnknown && <span className="text-xs text-muted-foreground"> · may be unknown</span>}
          </>
        )
      },
      {
        key: 'direction',
        header: '',
        className: 'w-20',
        cell: (row) => <Chip>{DIRECTION_WORD[row.direction]}</Chip>
      },
      {
        key: 'count',
        header: '#',
        className: 'w-14 text-right',
        cell: (row) => `${row.min}–${row.max ?? 'n'}`
      }
    ]}
  />
)

export const ParameterTable = ({
  parameters,
  roles = []
}: {
  parameters: readonly ParameterFragment[]
  roles?: readonly ProtocolRoleFragment[]
}) => (
  <RegistryTable
    rows={[
      ...parameters.map((p) => ({ ...p, scope: 'event' })),
      ...roles.flatMap((r) => r.parameters.map((p) => ({ ...p, scope: `each ${r.key}` })))
    ]}
    rowKey={(row) => `${row.scope}:${row.key}`}
    empty="Nothing is recorded per event."
    columns={[
      {
        key: 'key',
        header: 'Parameter',
        cell: (row) => <span className="font-mono text-xs">{row.key}</span>
      },
      {
        key: 'type',
        header: 'Type',
        cell: (row) =>
          row.choices?.length ? row.choices.map((c) => c.label?.trim() || c.value).join(' · ') : row.type.toLowerCase()
      },
      { key: 'unit', header: 'Unit', cell: (row) => row.unit ?? <None /> },
      {
        key: 'scope',
        header: 'Per',
        cell: (row) => <span className="text-muted-foreground">{row.scope}</span>
      }
    ]}
  />
)
