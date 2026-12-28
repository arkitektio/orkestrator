import {
  type LineageNodeKind,
  type MeasuredNodeFragment,
  useGetEntityMeasuredQuery,
  useGetProjectMeasuredQuery,
  useMeasuredFromQuery
} from '../../api/graphql'
import { Panel } from '../knowledge/parts'
import { KIND_ICON, SMART_BY_KIND } from './LineageNodes'
import { KIND_LABEL, titleOf } from './lineageGraph'

/** A node's name, linked to its page when its kind has one. */
const NodeName = ({
  kind,
  id,
  name,
  className
}: {
  kind: LineageNodeKind
  id: string
  name: string
  className?: string
}) => {
  const Smart = SMART_BY_KIND[kind]
  return Smart ? (
    <Smart.DetailLink object={{ id }} className={className}>
      {name}
    </Smart.DetailLink>
  ) : (
    <span className={className}>{name}</span>
  )
}

/** Measured values, each with where it was measured when that was not the start itself. */
export const MeasuredRows = ({
  rows,
  className = 'flex flex-col gap-2'
}: {
  rows: readonly MeasuredNodeFragment[]
  className?: string
}) => (
  <div className={className}>
    {rows.map((row) => {
      const Icon = KIND_ICON[row.kind]
      return (
        <div
          key={`${row.root}>${row.key}`}
          className="flex flex-row items-start gap-2 rounded-md border border-border/60 p-2"
        >
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="flex min-w-0 flex-col gap-1">
            <NodeName
              kind={row.kind}
              id={row.id}
              name={titleOf(row)}
              className="break-all text-sm font-medium hover:underline"
            />
            <div className="flex flex-row flex-wrap items-center gap-x-1 text-[0.625rem] uppercase tracking-wide text-muted-foreground">
              <span>{KIND_LABEL[row.kind]}</span>
              {row.source.key !== row.root && (
                <>
                  <span>· via</span>
                  <NodeName
                    kind={row.source.kind}
                    id={row.source.id}
                    name={titleOf(row.source)}
                    className="normal-case tracking-normal hover:text-foreground hover:underline"
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )
    })}
  </div>
)

/** What was measured from this data or from what was made from it; nothing when nothing was. */
export const MeasuredSection = ({ kind, id }: { kind: LineageNodeKind; id: string }) => {
  const { data } = useMeasuredFromQuery({
    variables: { starts: [{ kind, id }] },
    fetchPolicy: 'cache-and-network'
  })
  const rows = data?.measured ?? []
  if (rows.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-row items-baseline justify-between gap-2">
        <div className="text-xs font-semibold">Measured</div>
        <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
      </div>
      <MeasuredRows rows={rows} />
    </div>
  )
}

const MeasuredPanel = ({ rows }: { rows?: readonly MeasuredNodeFragment[] }) =>
  rows?.length ? (
    <Panel title="Measured" count={rows.length}>
      <MeasuredRows rows={rows} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" />
    </Panel>
  ) : null

/** What was measured from the data about an entity: walked on the server at every read. */
export const EntityMeasured = ({ id }: { id: string }) => {
  const { data } = useGetEntityMeasuredQuery({
    variables: { id },
    fetchPolicy: 'cache-and-network'
  })
  return <MeasuredPanel rows={data?.entity.measured} />
}

/** What was measured from the data about a project's entities and their parts. */
export const ProjectMeasured = ({ id }: { id: string }) => {
  const { data } = useGetProjectMeasuredQuery({
    variables: { id },
    fetchPolicy: 'cache-and-network'
  })
  return <MeasuredPanel rows={data?.project.measured} />
}
