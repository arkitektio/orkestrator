import { MikroEntity, MikroEntityKind, MikroEvent } from '@/core/linkers'
import { reportError } from '@/core/notify'
import type { Object } from '@/core/types'
import { Button } from '@/core/ui/button'
import { useMikro } from '@/mikro/api/funcs'
import { AlertTriangle, ChevronRight, Sparkle } from 'lucide-react'
import { Fragment } from 'react'
import {
  ChannelEvidence,
  type ChannelLabellingQuery,
  RoleDirection,
  ClassVerb,
  type KindRefFragment,
  useChannelLabellingQuery,
  useCreateClassMentionMutation
} from '../../api/graphql'
import { resolveSource } from './mentionTargets'

type Reading = ChannelLabellingQuery['channelLabelling']['channels'][number]

const EVIDENCE: Record<ChannelEvidence, string> = {
  [ChannelEvidence.Asserted]: 'said',
  [ChannelEvidence.Name]: 'by name',
  [ChannelEvidence.Spectrum]: 'by spectrum',
  [ChannelEvidence.Transmitted]: 'in transmitted light',
  [ChannelEvidence.Derived]: 'from stains'
}

const Kind = ({ kind }: { kind: KindRefFragment }) => (
  <MikroEntityKind.DetailLink object={kind} className="font-medium hover:underline">
    {kind.label}
  </MikroEntityKind.DetailLink>
)

const Evidence = ({ source }: { source: ChannelEvidence }) => (
  <span className="text-xs text-muted-foreground"> ({EVIDENCE[source]})</span>
)

type Shown = Reading['shows'][number]

/**
 * Where a derived claim comes from: each staining event on record, when, and
 * what it was done to; so a stain of a neighbour (another section on the same
 * slide) is seen for what it is. None on record is said outright.
 */
const StainEvents = ({ shown }: { shown: Shown }) => {
  if (shown.events.length === 0) {
    return (
      <p className="flex items-start gap-1 text-xs text-amber-600 dark:text-amber-400">
        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
        No staining on record applied this: it follows from the fluorophore alone.
      </p>
    )
  }
  return (
    <ul className="grid gap-0.5 pl-1 text-xs text-muted-foreground">
      {shown.events.map((event) => {
        const doneTo = event.participants.filter((p) => p.direction === RoleDirection.Through)
        return (
          <li key={event.id} className="min-w-0">
            <MikroEvent.DetailLink object={{ id: event.id }} className="text-foreground hover:underline">
              {event.protocol?.name ?? 'Event'}
            </MikroEvent.DetailLink>
            {event.start && <span> · {new Date(event.start).toLocaleDateString('sv-SE')}</span>}
            {doneTo.length > 0 && (
              <span>
                {' · on '}
                {doneTo.map((p, i) => (
                  <Fragment key={p.id}>
                    {i > 0 && ', '}
                    <MikroEntity.DetailLink object={{ id: p.entity.id }} className="text-foreground hover:underline">
                      {p.entity.name}
                    </MikroEntity.DetailLink>
                  </Fragment>
                ))}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** The bonds a shown kind was reached by: ★ fluorophore · the reagent bearing it › what that binds › … › the kind. */
const BondChain = ({ shown }: { shown: Shown }) => {
  const [fluorophore, ...reagents] = shown.path
  if (!fluorophore) return null
  return (
    <div className="grid gap-1">
    <div className="flex flex-wrap items-center gap-1 text-xs">
      <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-0.5">
        <Sparkle className="size-3 text-primary" />
        <Kind kind={fluorophore} />
      </span>
      {reagents.map((reagent, i) => (
        <Fragment key={reagent.id}>
          <span className="text-muted-foreground" title={i === 0 ? 'borne by' : 'binds, borne by'}>
            {i === 0 ? '·' : <ChevronRight className="size-3" />}
          </span>
          <span className="rounded-full border px-1.5 py-0.5">
            <Kind kind={reagent} />
          </span>
        </Fragment>
      ))}
      <ChevronRight className="size-3 text-muted-foreground" />
      <span className="rounded-full bg-muted px-1.5 py-0.5">
        <Kind kind={shown.kind} />
      </span>
    </div>
    <StainEvents shown={shown} />
    </div>
  )
}

/** Settle an undecided channel: one DETECTS mention, on that channel's anchor. */
const Settle = ({ dataset, reading }: { dataset: string; reading: Reading }) => {
  const client = useMikro()
  const [create] = useCreateClassMentionMutation({
    refetchQueries: ['ChannelLabelling', 'GetClassMentions']
  })
  const detects = (kind: KindRefFragment) => async () => {
    try {
      const source = await resolveSource(client, { kind: 'dataset', id: dataset }, reading.index)
      await create({ variables: { input: { verb: ClassVerb.Detects, kind: kind.id, source } } })
    } catch (error) {
      reportError(error, "Couldn't say what the channel detects")
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      Detects?
      {reading.candidates.map((kind) => (
        <Button
          key={kind.id}
          variant="outline"
          size="sm"
          className="h-6 px-2 text-xs"
          onClick={detects(kind)}
        >
          {kind.label}
        </Button>
      ))}
    </div>
  )
}

const ChannelRow = ({ dataset, reading }: { dataset: string; reading: Reading }) => (
  <li className="grid gap-1 rounded-md border p-2 text-sm">
    <div className="flex items-baseline gap-1.5">
      <span className="font-mono text-xs text-muted-foreground">
        {reading.index == null ? 'all' : `c${reading.index}`}
      </span>
      {reading.name && <span className="truncate">{reading.name}</span>}
      {reading.spectrum && (reading.spectrum.excitation || reading.spectrum.emission) && (
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {reading.spectrum.excitation ?? '?'} → {reading.spectrum.emission ?? '?'}
        </span>
      )}
    </div>
    {reading.fluorophores.length > 0 && (
      <div>
        <span className="text-xs text-muted-foreground">detects </span>
        {reading.fluorophores.map((detected, i) => (
          <span key={detected.kind.id}>
            {i > 0 && ', '}
            <Kind kind={detected.kind} />
            <Evidence source={detected.source} />
          </span>
        ))}
      </div>
    )}
    {reading.shows.length > 0 ? (
      <div>
        <span className="text-xs text-muted-foreground">shows </span>
        {reading.shows.map((shown, i) => (
          <span
            key={shown.kind.id}
            title={[
              [...shown.path.map((k) => k.label), shown.kind.label].join(' → '),
              ...shown.events.map(
                (e) => `${e.protocol?.name ?? 'Event'} · ${e.start ? new Date(e.start).toLocaleDateString() : 'unknown date'}`
              )
            ].join('\n')}
          >
            {i > 0 && ', '}
            <Kind kind={shown.kind} />
            <Evidence source={shown.source} />
          </span>
        ))}
        {reading.shows
          .filter((shown) => shown.source === ChannelEvidence.Derived)
          .map((shown) => (
            <BondChain key={shown.kind.id} shown={shown} />
          ))}
      </div>
    ) : (
      reading.fluorophores.length > 0 && (
        <p className="text-xs text-muted-foreground">
          No stain on record leads from this {reading.transmitted ? 'dye' : 'fluorophore'} to a target.
        </p>
      )
    )}
    {reading.conflict && (
      <p className="flex items-start gap-1 text-xs text-amber-600 dark:text-amber-400">
        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
        {reading.conflict}
      </p>
    )}
    {reading.fluorophores.length === 0 && reading.candidates.length > 0 && (
      <Settle dataset={dataset} reading={reading} />
    )}
  </li>
)

/** What each channel shows, computed from the stains on record: nothing here is stored. */
export const ChannelsSection = ({ object }: { identifier: string; object: Object }) => {
  const { data, error } = useChannelLabellingQuery({ variables: { dataset: object.id } })
  if (error) return <p className="p-3 text-xs text-muted-foreground">{error.message}</p>
  const labelling = data?.channelLabelling
  if (!labelling) return null
  const said = labelling.channels.some(
    (c) => c.fluorophores.length || c.shows.length || c.candidates.length
  )
  // Measuring nothing, the sidebar is the search to say which sample it is (KnowledgeSection);
  // the channels follow once the sample's stains can be read.
  if (labelling.entities.length === 0 && !said) return null
  return (
    <div className="grid gap-2 p-3">
      {labelling.entities.length > 0 && !labelling.acquiredAt && (
        <p className="text-xs text-muted-foreground">
          Acquisition time unknown: every stain of the sample counts.
        </p>
      )}
      {said ? (
        <ul className="grid gap-1.5">
          {labelling.channels.map((reading) => (
            <ChannelRow key={reading.index ?? 'all'} dataset={object.id} reading={reading} />
          ))}
        </ul>
      ) : (
        labelling.entities.length > 0 && (
          <p className="text-xs text-muted-foreground">
            No stain of the sample bears a fluorophore yet.
          </p>
        )
      )}
    </div>
  )
}
