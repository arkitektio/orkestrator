import {
  MikroEntity,
  MikroEntityKind,
  MikroMeasurementEvent,
  MikroProtocol,
  MikroProtocolEvent
} from '@/core/linkers'
import type { ReactNode } from 'react'
import {
  type KindCategory,
  type ListInstanceMentionFragment,
  type ListProtocolEventFragment,
  type ParameterFragment,
  type ProtocolRoleFragment
} from '../../api/graphql'
import { CATEGORY_LABEL } from '../entity/categories'
import { DIRECTION_WORD } from '../entity/roles'
import { formatParameters } from '../entity/entityFacts'
import { measurementName } from '../entity/Measurements'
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
  rows: readonly ListProtocolEventFragment[] | undefined
  empty?: ReactNode
  showProtocol?: boolean
}) => (
  <RegistryTable
    loading={loading}
    rows={rows && [...rows].sort((a, b) => b.start.localeCompare(a.start))}
    rowKey={(row) => row.id}
    empty={empty}
    columns={[
      {
        key: 'when',
        header: 'When',
        className: 'w-28',
        cell: (row) => (
          <MikroProtocolEvent.Smart object={row}>
            <MikroProtocolEvent.DetailLink object={row} className="hover:underline">
              <When at={row.start} />
            </MikroProtocolEvent.DetailLink>
          </MikroProtocolEvent.Smart>
        )
      },
      ...(showProtocol
        ? [
            {
              key: 'protocol',
              header: 'Protocol',
              cell: (row: ListProtocolEventFragment) => (
                <MikroProtocol.DetailLink
                  object={row.protocol}
                  className="font-medium hover:underline"
                >
                  {row.protocol.name}
                </MikroProtocol.DetailLink>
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
                <MikroEntity.DetailLink object={participant.entity} className="hover:underline">
                  {participant.entity.name}
                </MikroEntity.DetailLink>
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
            formatParameters(row.parameters, row.protocolVersion.parameters) || <None />
          )
      },
      {
        key: 'version',
        header: 'Version',
        className: 'w-20',
        cell: (row) => <Chip>v{row.protocolVersion.number}</Chip>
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
        className: 'w-28',
        cell: (row) => (
          <span className="text-[0.65rem] uppercase text-muted-foreground">
            {row.verb.toLowerCase()}
            {featureTag(row.feature) && <span className="normal-case"> · {featureTag(row.feature)}</span>}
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
        key: 'region',
        header: 'Region',
        cell: (row) =>
          row.region ? (
            <MikroEntityKind.DetailLink object={row.region} className="hover:underline">
              {row.region.label}
            </MikroEntityKind.DetailLink>
          ) : (
            <None />
          )
      },
      ...(showMeasurement
        ? [
            {
              key: 'measurement',
              header: 'Measurement',
              cell: (row: ListInstanceMentionFragment) =>
                row.measurement ? (
                  <MikroMeasurementEvent.DetailLink
                    object={row.measurement}
                    className="hover:underline"
                  >
                    {measurementName(row.measurement)}
                  </MikroMeasurementEvent.DetailLink>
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
      { key: 'admits', header: 'Takes', cell: (row) => admits(row) },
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
          row.choices?.length ? row.choices.join(' · ') : row.type.toLowerCase()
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
