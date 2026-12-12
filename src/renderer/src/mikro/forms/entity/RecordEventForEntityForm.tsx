import { useDialog } from '@/core/dialogs/registry'
import { DialogBody, DialogDescription, DialogHeader, DialogTitle } from '@/core/ui/dialog'
import { ErrorNote } from '@/core/ui/error-note'
import { ChevronRight, Plus, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useGetPlayableProtocolsQuery } from '../../api/graphql'
import { GlyphTile } from '../../components/entity/reagentIcons'
import { canPlay, roleIcon, roleName } from '../../components/entity/roles'
import { newProtocolLink } from '../../components/protocol/links'
import { admits } from '../../components/knowledge/tables'

/**
 * Record an event an entity took part in: each protocol it can take part in,
 * once per role it can fill, and a way to write a new protocol right here
 * when none of them is the one that was done.
 */
export const RecordEventForEntityForm = ({ entity }: { entity: string }) => {
  const { openDialog, closeDialog } = useDialog()
  const navigate = useNavigate()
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
          {kind ? `What was done to this ${kind.label}, or happened to it?` : 'What was done?'}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-2">
        {error && <ErrorNote error={error} title="Couldn't load the protocols" />}
        {!data && loading && <p className="text-sm text-muted-foreground">Loading protocols…</p>}
        {choices.map(({ protocol, role }) => (
          <button
            key={`${protocol.id}:${role.key}`}
            type="button"
            className="flex items-center gap-3 rounded-lg border border-border/60 p-2.5 text-left hover:bg-muted/40"
            onClick={() =>
              openDialog(
                'recordevent',
                { protocol: protocol.id, entity, role: role.key },
                { size: 'large' }
              )
            }
          >
            <GlyphTile icon={roleIcon(role)} size="lg" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{protocol.name}</span>
              <span className="text-xs text-muted-foreground">
                as <span className="font-medium text-foreground">{roleName(role)}</span>
                {' · '}takes {admits(role)} · v{protocol.version.number}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        ))}
        {/* Done by no one: a birth, a death. */}
        <button
          type="button"
          className="flex items-center gap-3 rounded-lg border border-dashed border-border p-2.5 text-left text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          onClick={() => openDialog('recordoccurrence', { entity }, { size: 'large' })}
        >
          <GlyphTile icon={Sparkles} size="lg" className="border-dashed bg-transparent" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium text-foreground">Something happened…</span>
            <span className="text-xs">Done by no one: a birth, a death, a seizure.</span>
          </div>
          <ChevronRight className="h-4 w-4" />
        </button>
        {/* Always there: the protocol that was done may not be written down yet. */}
        {kind && (
          <button
            type="button"
            className="flex items-center gap-3 rounded-lg border border-dashed border-border p-2.5 text-left text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            onClick={() => {
              closeDialog()
              navigate(newProtocolLink(entity))
            }}
          >
            <GlyphTile icon={Plus} size="lg" className="border-dashed bg-transparent" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium text-foreground">New protocol…</span>
              <span className="text-xs">
                {choices.length === 0
                  ? `No protocol takes a ${kind.label} yet. Write one, then record it.`
                  : 'Something else was done. Write it down, then record it.'}
              </span>
            </div>
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </DialogBody>
    </>
  )
}
