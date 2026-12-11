import { useDialog } from '@/core/dialogs/registry'
import { RekuestTask } from '@/core/linkers'
import type { Object } from '@/core/types'
import { Button } from '@/core/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/core/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/core/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/core/ui/select'
import { Hand, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { AgentKind, type PeopleQuery, usePeopleQuery, useTasksOnQuery } from '../api/graphql'
import { AssignErrorNote } from '../components/AssignErrorNote'
import { useAssign } from '../hooks/useAssign'
import { statusBucket, TaskStatusIcon } from '../lib/taskStatus'
import { objectSlot } from "./objectSlot";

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
              {agent.name}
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

/** How many open tasks get a chip of their own in the bar; the rest are in the popover. */
const INLINE = 3

/** In an object's page bar: what is being done with it (every task that takes it), and "Assign to…". */
export const AssignTrack = ({ identifier, object }: { identifier: string; object: Object }) => {
  const id = String(object.id)
  const { openDialog } = useDialog()
  const { data } = useTasksOnQuery({
    variables: { actedOn: [`${identifier}:${id}`] },
    // Others' tasks move without us: looked at again now and then, and on return to the window.
    pollInterval: 20_000,
    fetchPolicy: 'cache-and-network'
  })
  const tasks = data?.tasks ?? []
  const open = tasks.filter((task) => !task.isDone)
  const assignTo = () => openDialog('assignto', { identifier, objects: [id] })

  return (
    <div className="flex items-center gap-1">
      {open.slice(0, INLINE).map((task) => (
        <RekuestTask.DetailLink
          key={task.id}
          object={task}
          className="flex max-w-40 items-center gap-1 rounded-full border px-2 py-0.5 text-xs hover:bg-muted"
        >
          <TaskStatusIcon
            kind={task.latestEventKind}
            isDone={task.isDone}
            className="h-3 w-3 shrink-0"
          />
          <span className="truncate">{task.action.name}</span>
        </RekuestTask.DetailLink>
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs">
            <UserPlus className="h-3.5 w-3.5" />
            {open.length > INLINE
              ? `+${open.length - INLINE}`
              : tasks.length > 0
                ? tasks.length
                : 'Assign'}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="flex w-80 flex-col gap-2 p-2">
          <Button size="sm" variant="outline" className="justify-start gap-2" onClick={assignTo}>
            <UserPlus className="h-4 w-4" /> Assign to…
          </Button>
          {tasks.length === 0 && (
            <div className="px-1 text-xs text-muted-foreground">
              Nothing has been done with this yet.
            </div>
          )}
          {tasks.map((task) => (
            <RekuestTask.DetailLink
              key={task.id}
              object={task}
              className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted"
            >
              <TaskStatusIcon
                kind={task.latestEventKind}
                isDone={task.isDone}
                className="h-3.5 w-3.5 shrink-0"
              />
              <span className="min-w-0 flex-1 truncate">{task.action.name}</span>
              <span
                className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
                title={statusBucket(task.latestEventKind, task.isDone)}
              >
                {task.agent?.kind === AgentKind.Human && <Hand className="h-3 w-3" />}
                {task.agent?.name}
              </span>
            </RekuestTask.DetailLink>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  )
}
