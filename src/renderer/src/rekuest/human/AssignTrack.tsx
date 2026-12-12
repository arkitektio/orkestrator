import { useSelf } from '@/core/connection/useSelf'
import { useDialog } from '@/core/dialogs/registry'
import { RekuestTask } from '@/core/linkers'
import { StructureDisplay } from '@/core/smart/display/StructureDisplay'
import type { Object } from '@/core/types'
import { Button } from '@/core/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/core/ui/popover'
import { cn } from '@/core/util/utils'
import { AnimatePresence, motion } from 'framer-motion'
import { UserPlus } from 'lucide-react'
import React from 'react'
import { AgentKind, TaskEventKind, type TasksOnQuery, useTasksOnQuery } from '../api/graphql'
import { ActionMonogram } from '../components/logo/ActionMonogram'
import { BlokLogo } from '../components/logo/BlokLogo'
import { statusBucket, TaskStatusIcon } from '../lib/taskStatus'

type OpenTask = TasksOnQuery['tasks'][number]

/** How many open tasks get a chip of their own in the bar; the rest are behind "+N". */
const INLINE = 5

/** The folded chip: one avatar. */
const FOLDED = 28

/** How long the pointer may be gone before the chip folds again. */
const FOLD_DELAY = 150

/** Over the blurred avatar: lighter behind the disc, enough further right to read text on. */
const SCRIM =
  'linear-gradient(to right, color-mix(in oklab, var(--background) 35%, transparent) 1.75rem, ' +
  'color-mix(in oklab, var(--background) 72%, transparent) 3.5rem, ' +
  'color-mix(in oklab, var(--background) 82%, transparent))'

const SPRING = { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 } as const

/** The events that say someone (or something) is on it, not just that it was handed over. */
const UNDER_WAY = new Set<TaskEventKind>([
  TaskEventKind.Started,
  TaskEventKind.Progress,
  TaskEventKind.Resumed,
  TaskEventKind.Resuming,
  TaskEventKind.Yield,
  TaskEventKind.Log,
  TaskEventKind.Inform,
  TaskEventKind.Effect,
  TaskEventKind.Delegate
])

/**
 * Where an open task stands, in the todo chips' colours: red still to do, yellow under way or
 * waiting, red again when it went wrong. A person's task says To do / Doing, an app's Queued /
 * Running.
 */
const standing = (task: OpenTask, person: boolean): { ring: string; label: string } => {
  switch (statusBucket(task.latestEventKind, task.isDone)) {
    case 'error':
      return { ring: 'ring-destructive', label: 'Failed' }
    case 'lost':
      return { ring: 'ring-warning', label: 'Lost' }
    case 'cancelled':
      return { ring: 'ring-muted-foreground', label: 'Cancelled' }
    case 'held':
      return { ring: 'ring-warning', label: 'Waiting for approval' }
    case 'paused':
      return { ring: 'ring-warning', label: 'Paused' }
    case 'done':
      return { ring: 'ring-success', label: 'Done' }
  }
  return UNDER_WAY.has(task.latestEventKind)
    ? { ring: 'ring-warning', label: person ? 'Doing' : 'Running' }
    : { ring: 'ring-destructive', label: person ? 'To do' : 'Queued' }
}

/**
 * Open as long as the pointer is on it, or keyboard focus is inside it (`:focus-visible`, so a
 * click does not pin it open), with a short grace period so passing over its link does not fold it.
 */
const useUnfold = () => {
  const [hovered, setHovered] = React.useState(false)
  const [focused, setFocused] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  React.useEffect(() => () => clearTimeout(timer.current), [])

  return {
    open: hovered || focused,
    handlers: {
      onPointerEnter: () => {
        clearTimeout(timer.current)
        setHovered(true)
      },
      onPointerLeave: () => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setHovered(false), FOLD_DELAY)
      },
      onFocus: (event: React.FocusEvent<HTMLElement>) => {
        if (event.target.matches(':focus-visible')) setFocused(true)
      },
      onBlur: (event: React.FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }
    }
  }
}

/** Who an open task is with, as the chip's face: the person's avatar, or the action's logo. */
const Face = ({ task, sub, className }: { task: OpenTask; sub?: string; className?: string }) =>
  sub ? (
    <StructureDisplay
      identifier="@lok/user"
      id={sub}
      variant="avatar"
      className={cn('after:hidden [&>[data-slot=avatar-fallback]]:text-[0.6rem]', className)}
    />
  ) : (
    <span className={cn('flex items-center justify-center overflow-hidden bg-muted', className)}>
      {task.action.logo ? (
        <BlokLogo blok={task.action.logo} className="size-full p-1" />
      ) : (
        <ActionMonogram name={task.action.name} className="size-full text-[0.6rem]" />
      )}
    </span>
  )

/**
 * One open task on the object, as the todo track drew its items. Folded, it is the person's
 * avatar (an app's task: the action's logo) in a ring the colour of where the task stands.
 * Unfolded (hover or keyboard focus), the avatar spreads blurred behind the pill and the task
 * slides in: what is being done, linked to the task, and who it is with and where it stands.
 */
const TaskChip = ({ task, me }: { task: OpenTask; me: string | null }) => {
  const { open, handlers } = useUnfold()
  const person = task.agent?.kind === AgentKind.Human
  const sub = person ? task.agent?.user?.sub : undefined
  const mine = sub !== undefined && sub === me
  const { ring, label } = standing(task, person)

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6, width: 0 }}
      animate={{ opacity: 1, scale: 1, width: open ? 'auto' : FOLDED }}
      exit={{ opacity: 0, scale: 0.6, width: 0, marginRight: -6 }}
      transition={SPRING}
      className="relative shrink-0"
      {...handlers}
    >
      <div
        className={cn(
          'relative isolate flex h-7 min-w-7 items-center overflow-hidden rounded-full bg-muted ring-2 transition-[box-shadow] duration-300',
          ring
        )}
        title={open ? undefined : `${task.action.name} · ${mine ? 'yours' : label}`}
        role="group"
        aria-label={`${task.action.name} · ${mine ? 'yours' : label}`}
        // A keyboard way in while folded: focusing the pill unfolds it.
        tabIndex={0}
      >
        {/* Unfolded, the person's picture spreads blurred behind the whole pill. */}
        {sub && (
          <motion.span
            aria-hidden
            className="absolute inset-0 overflow-hidden"
            initial={false}
            animate={{ opacity: open ? 0.55 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <StructureDisplay
              identifier="@lok/user"
              id={sub}
              variant="avatar"
              className="absolute inset-0 size-full scale-150 rounded-none blur-md after:hidden [&>*]:rounded-none [&>[data-slot=avatar-fallback]]:hidden"
            />
          </motion.span>
        )}

        {/* Keeps the text legible over it. */}
        <motion.span
          aria-hidden
          className="absolute inset-0"
          style={{ backgroundImage: SCRIM }}
          initial={false}
          animate={{ opacity: open ? 1 : 0 }}
          transition={{ duration: 0.18 }}
        />

        {/* Who it is with, always crisp at the left: the whole chip when folded. */}
        <Face task={task} sub={sub} className="absolute left-0 top-0 size-7 rounded-full" />

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="content"
              className="relative flex min-w-0 items-center gap-1.5 py-0.5 pl-8 pr-2.5"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8, transition: { duration: 0.1 } }}
              transition={{ ...SPRING, delay: 0.04 }}
            >
              <RekuestTask.DetailLink
                object={task}
                className="max-w-44 truncate whitespace-nowrap text-xs font-medium text-foreground hover:underline"
              >
                {task.action.name}
              </RekuestTask.DetailLink>
              <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[0.65rem] text-muted-foreground">
                {mine ? (
                  'Waiting on you'
                ) : (
                  <>
                    {sub ? (
                      <StructureDisplay identifier="@lok/user" id={sub} variant="inline" />
                    ) : (
                      task.agent?.name
                    )}
                    <span aria-hidden>·</span>
                    {label}
                  </>
                )}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

/** The open tasks past the chips, as rows. */
const MoreTasks = ({ tasks }: { tasks: OpenTask[] }) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button variant="ghost" size="sm" className="h-7 rounded-full px-2 text-xs tabular-nums">
        +{tasks.length}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" className="flex w-80 flex-col gap-1 p-2">
      {tasks.map((task) => (
        <RekuestTask.DetailLink
          key={task.id}
          object={task}
          className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted"
        >
          <TaskStatusIcon kind={task.latestEventKind} isDone={task.isDone} className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{task.action.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {task.agent?.kind === AgentKind.Human && task.agent.user?.sub ? (
              <StructureDisplay identifier="@lok/user" id={task.agent.user.sub} variant="inline" />
            ) : (
              task.agent?.name
            )}
          </span>
        </RekuestTask.DetailLink>
      ))}
    </PopoverContent>
  </Popover>
)

/**
 * In an object's page bar: what is under way with it, each open task as a chip (a person's with
 * their avatar), and "Assign", which asks whom straight away.
 */
export const AssignTrack = ({ identifier, object }: { identifier: string; object: Object }) => {
  const id = String(object.id)
  const { openDialog } = useDialog()
  const self = useSelf().userId
  const me = self === null ? null : String(self)
  const { data } = useTasksOnQuery({
    variables: { actedOn: [`${identifier}:${id}`] },
    // Others' tasks move without us: looked at again now and then, and on return to the window.
    pollInterval: 20_000,
    fetchPolicy: 'cache-and-network'
  })
  const tasks = data?.tasks ?? []

  return (
    <div className="flex items-center gap-1.5">
      <AnimatePresence initial={false}>
        {tasks.slice(0, INLINE).map((task) => (
          <TaskChip key={task.id} task={task} me={me} />
        ))}
      </AnimatePresence>
      {tasks.length > INLINE && <MoreTasks tasks={tasks.slice(INLINE)} />}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 gap-1 px-2 text-xs"
        onClick={() => openDialog('assignto', { identifier, objects: [id] })}
      >
        <UserPlus className="h-3.5 w-3.5" />
        Assign
      </Button>
    </div>
  )
}
