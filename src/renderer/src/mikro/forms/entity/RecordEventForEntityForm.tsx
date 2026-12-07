import { useDialog } from '@/core/dialogs/registry'
import { DialogBody, DialogDescription, DialogHeader, DialogTitle } from '@/core/ui/dialog'
import { ErrorNote } from '@/core/ui/error-note'
import { ChevronRight } from 'lucide-react'
import {
  type KindCategory,
  type ProtocolRoleFragment,
  RoleDirection,
  useGetPlayableProtocolsQuery
} from '../../api/graphql'
import { IconTile, OBJECT_ICON } from '../../components/knowledge/icons'
import { admits } from '../../components/knowledge/tables'

/** Whether an entity of this kind can fill the role: one naming no kinds and no categories takes anything. */
export const canPlay = (
  role: ProtocolRoleFragment,
  kind: { key: string; category: KindCategory }
) =>
  role.direction === RoleDirection.In &&
  ((!role.kinds.length && !role.categories.length) ||
    role.kinds.includes(kind.key) ||
    role.categories.includes(kind.category))

/** Record an event an entity took part in: each protocol it can take part in, once per role it can fill. */
export const RecordEventForEntityForm = ({ entity }: { entity: string }) => {
  const { openDialog } = useDialog()
  const { data, error, loading } = useGetPlayableProtocolsQuery({
    variables: { entity },
    fetchPolicy: 'cache-and-network'
  })
  const kind = data?.entity.kind
  const choices = (data?.protocols ?? []).flatMap((protocol) =>
    protocol.roles.filter((role) => kind && canPlay(role, kind)).map((role) => ({ protocol, role }))
  )

  return (
    <>
      <DialogHeader>
        <DialogTitle>Record event{data && ` for ${data.entity.name}`}</DialogTitle>
        <DialogDescription>
          {kind
            ? `The protocols a ${kind.label} can take part in, and as what.`
            : 'Which protocol, and in which role?'}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-2">
        {error && <ErrorNote error={error} title="Couldn't load the protocols" />}
        {!data && loading && <p className="text-sm text-muted-foreground">Loading protocols…</p>}
        {data && choices.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No protocol has a role a {kind?.label ?? 'thing of this kind'} can fill. Add one in the
            protocol editor.
          </p>
        )}
        {choices.map(({ protocol, role }) => (
          <button
            key={`${protocol.id}:${role.key}`}
            type="button"
            className="flex items-center gap-3 rounded-lg border border-border/60 p-3 text-left hover:bg-muted/40"
            onClick={() =>
              openDialog(
                'recordevent',
                { protocol: protocol.id, entity, role: role.key },
                { size: 'large' }
              )
            }
          >
            <IconTile icon={OBJECT_ICON.protocol} size="sm" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{protocol.name}</span>
              <span className="text-xs text-muted-foreground">
                as{' '}
                <span className="font-medium text-foreground">
                  {role.implicit ? 'reagent used' : role.key}
                </span>{' '}
                · takes {admits(role)} · v{protocol.version.number}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        ))}
      </DialogBody>
    </>
  )
}
