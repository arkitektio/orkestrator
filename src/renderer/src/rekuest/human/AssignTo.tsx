import { useDialog } from '@/core/dialogs/registry'
import { StructureDisplay } from '@/core/smart/display/StructureDisplay'
import { Button } from '@/core/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/core/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/core/ui/select'
import { useState } from 'react'
import { type PeopleQuery, usePeopleQuery } from '../api/graphql'
import { AssignErrorNote } from '../components/AssignErrorNote'
import { useAssign } from '../hooks/useAssign'
import { objectSlot } from "./objectSlot";

/**
 * A person's agent named by lok: rekuest only knows a placeholder name for a human agent (its
 * client and user ids), so the name comes from the user the agent belongs to.
 */
const PersonName = ({ agent }: { agent: { name: string; user?: { sub: string } | null } }) =>
  agent.user?.sub ? (
    <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="inline" fallback={agent.name} />
  ) : (
    <>{agent.name}</>
  )

/**
 * Pick a person, then one of the things they do that takes these objects (or just whom, for
 * `action`). One object: the assign form follows, the object filled in. Several: one task each,
 * at once, when nothing else is asked; otherwise only what asks nothing more is offered.
 */
export const AssignToDialog = (props: {
  identifier: string
  objects: string[]
  action?: string
}) => {
  const { data } = usePeopleQuery()
  const { openDialog, closeDialog } = useDialog()
  const { assign } = useAssign()
  const [person, setPerson] = useState<string>()
  const [failure, setFailure] = useState<unknown>(null)
  const [sending, setSending] = useState(false)
  const many = props.objects.length > 1

  const offers = (implementations: PeopleQuery['agents'][number]['implementations']) =>
    implementations.flatMap((implementation) => {
      if (props.action && implementation.action.id !== props.action) return []
      const slot = objectSlot(implementation.action.args, props.identifier, props.objects[0] ?? '')
      if (!slot) return []
      // Several objects run as they are: nothing else may be asked.
      const asksMore = implementation.action.args.some(
        (arg) => arg.key !== slot.key && !arg.nullable
      )
      return many && asksMore ? [] : [{ implementation, slot }]
    })
  const people = (data?.agents ?? []).filter((agent) => offers(agent.implementations).length > 0)
  const chosen = people.find((agent) => agent.id === person)
  const doable = chosen ? offers(chosen.implementations) : []

  const start = async (implementation: string, slot: { key: string; value: unknown }) => {
    if (!many) {
      openDialog('assign', {
        target: { implementation },
        args: { [slot.key]: slot.value },
        hidden: { [slot.key]: true },
        bloks: false
      })
      return
    }
    setSending(true)
    setFailure(null)
    try {
      for (const object of props.objects) {
        const one = objectSlot(
          doable.find((d) => d.implementation.id === implementation)!.implementation.action.args,
          props.identifier,
          object
        )!
        await assign({ implementation, args: { [one.key]: one.value }, capture: false })
      }
      closeDialog()
    } catch (e) {
      setFailure(e)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Assign to…</DialogTitle>
        <DialogDescription>
          {many
            ? `${props.objects.length} items: one task each, for someone in your organization.`
            : 'Someone in your organization, and what they should do with this.'}
        </DialogDescription>
      </DialogHeader>
      <Select value={person} onValueChange={setPerson}>
        <SelectTrigger>
          <SelectValue placeholder="Who?" />
        </SelectTrigger>
        <SelectContent>
          {people.map((agent) => (
            <SelectItem key={agent.id} value={agent.id}>
              <PersonName agent={agent} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {data && people.length === 0 && (
        <div className="text-sm text-muted-foreground">
          Nobody does this yet: people appear once they have opened their inbox.
        </div>
      )}
      {chosen && (
        <div className="flex flex-col gap-1">
          {doable.map(({ implementation, slot }) => (
            <Button
              key={implementation.id}
              variant="ghost"
              disabled={sending}
              className="h-auto flex-col items-start gap-0 py-2 text-left"
              onClick={() => start(implementation.id, slot)}
            >
              <span>{implementation.action.name}</span>
              {implementation.action.description && (
                <span className="text-xs font-normal text-muted-foreground">
                  {implementation.action.description}
                </span>
              )}
            </Button>
          ))}
        </div>
      )}
      <AssignErrorNote error={failure} />
    </div>
  )
}
