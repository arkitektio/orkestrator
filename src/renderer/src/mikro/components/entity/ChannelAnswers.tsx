import { reportError } from '@/core/notify'
import { Button } from '@/core/ui/button'
import { useMikro } from '@/mikro/api/funcs'
import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'
import { type ChannelLabellingQuery, ClassVerb, useCreateClassMentionMutation } from '../../api/graphql'
import { resolveSource } from './mentionTargets'

type Channel = ChannelLabellingQuery['channelLabelling']['channels'][number]
type Reading = Pick<Channel, 'index' | 'candidates'>

/** Say what a channel detects: one DETECTS mention, on that channel's anchor. */
const useDetects = (dataset: string, reading: Reading) => {
  const client = useMikro()
  const [create] = useCreateClassMentionMutation({
    refetchQueries: ['ChannelLabelling', 'GetClassMentions']
  })
  return async (kind: string) => {
    try {
      const source = await resolveSource(client, { kind: 'dataset', id: dataset }, reading.index)
      await create({ variables: { input: { verb: ClassVerb.Detects, kind, source } } })
    } catch (error) {
      reportError(error, "Couldn't say what the channel detects")
    }
  }
}

/** A fluorophore its light says it shows, with why. Kept once somebody says so. */
export const ByItsLight = ({
  dataset,
  reading,
  shown
}: {
  dataset: string
  reading: Reading
  shown: Channel['fluorophores'][number]
}) => {
  const detects = useDetects(dataset, reading)
  return (
    <div className="flex items-start gap-2">
      {shown.reason && <p className="text-xs text-muted-foreground">{shown.reason}</p>}
      <Button
        variant="outline"
        size="sm"
        className="ml-auto h-6 shrink-0 px-2 text-xs"
        onClick={() => detects(shown.kind.id)}
      >
        Confirm
      </Button>
    </div>
  )
}

/** Those it could be, where its light does not decide. */
export const Candidates = ({ dataset, reading }: { dataset: string; reading: Reading }) => {
  const detects = useDetects(dataset, reading)
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      <span>Not clear. Which one is it?</span>
      {reading.candidates.map((kind) => (
        <Button
          key={kind.id}
          variant="outline"
          size="sm"
          className="h-6 px-2 text-xs"
          onClick={() => detects(kind.id)}
        >
          {kind.label}
        </Button>
      ))}
    </div>
  )
}

type SampleDye = ChannelLabellingQuery['channelLabelling']['dyes'][number]

/** How a dye came to be on the sample: "YFP: carried by Mouse 7", "Alexa Fluor 488: Staining, 3 Mar 2026". Null: not on record. */
export const dyeOrigin = ({ kind, carriedBy, events }: SampleDye): string | null => {
  const ways = [
    ...(carriedBy.length > 0 ? [`carried by ${carriedBy.map(({ name }) => name).join(', ')}`] : []),
    ...events.map(({ protocol, start }) => {
      const day = start && new Date(start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      return [protocol?.name ?? 'Put on', day].filter(Boolean).join(', ')
    })
  ]
  return ways.length > 0 ? `${kind.label}: ${ways.join('; ')}` : null
}

/** What is on record of a channel does not agree. */
export const Conflict = ({ children }: { children: ReactNode }) => (
  <p className="flex items-start gap-1 text-xs text-amber-600 dark:text-amber-400">
    <AlertTriangle className="mt-0.5 size-3 shrink-0" />
    {children}
  </p>
)
