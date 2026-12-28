import { MikroEntityKind, MikroEvent } from '@/core/linkers'
import type { Object } from '@/core/types'
import { AlertTriangle, ChevronRight, Sparkle } from 'lucide-react'
import { Fragment } from 'react'
import {
  ChannelEvidence,
  type ChannelLabellingQuery,
  RoleDirection,
  type KindRefFragment,
  useChannelLabellingQuery
} from '../../api/graphql'
import { ByItsLight, Candidates, Conflict, dyeOrigin } from './ChannelAnswers'
import { SpectraPrompt } from './SpectraPrompt'
import { ParticipantName } from './ParticipantName'

type Reading = ChannelLabellingQuery['channelLabelling']['channels'][number]

const EVIDENCE: Record<ChannelEvidence, string> = {
  [ChannelEvidence.Asserted]: 'said',
  [ChannelEvidence.Spectrum]: 'by its light',
  [ChannelEvidence.Name]: 'by name',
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
                    <ParticipantName participant={p} className="text-foreground hover:underline" />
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

const ChannelRow = ({ dataset, reading }: { dataset: string; reading: Reading }) => (
  <li className="grid gap-1 rounded-md border p-2 text-sm">
    <div className="flex items-baseline gap-1.5">
      <span className="font-mono text-xs text-muted-foreground">
        {reading.index == null ? 'all' : `c${reading.index}`}
      </span>
      {reading.name && <span className="truncate">{reading.name}</span>}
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
        {reading.fluorophores
          .filter(({ source }) => source === ChannelEvidence.Spectrum)
          .map((shown) => (
            <ByItsLight
              key={shown.kind.id}
              dataset={dataset}
              reading={reading}
              shown={shown}
            />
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
    {reading.conflict && <Conflict>{reading.conflict}</Conflict>}
    {reading.candidates.length > 0 && <Candidates dataset={dataset} reading={reading} />}
  </li>
)

/** What each channel shows: what was said, else the fluorophore on the sample its light shows. */
export const ChannelsSection = ({ object }: { identifier: string; object: Object }) => {
  const { data, error } = useChannelLabellingQuery({ variables: { dataset: object.id } })
  const labelling = data?.channelLabelling
  if (error) return <p className="p-3 text-xs text-muted-foreground">{error.message}</p>
  if (!labelling) return null
  const said = labelling.channels.some(
    ({ fluorophores, shows, candidates }) => fluorophores.length || shows.length || candidates.length
  )
  const dyes = [
    ...new Set([
      ...labelling.dyes.map(({ kind }) => kind.id),
      ...labelling.channels.flatMap(({ fluorophores, candidates }) => [...fluorophores.map(({ kind }) => kind.id), ...candidates.map(({ id }) => id)])
    ])
  ]
  const origins = labelling.dyes.flatMap((dye) => dyeOrigin(dye) ?? [])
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
            <ChannelRow
              key={reading.index ?? 'all'}
              dataset={object.id}
              reading={reading}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          {labelling.dyes.length > 0
            ? 'Nothing fluorescent on record for the sample fits the light of these channels.'
            : 'Nothing fluorescent is on record for the sample.'}
        </p>
      )}
      {origins.length > 0 && (
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {origins.map((origin) => (
            <li key={origin}>{origin}</li>
          ))}
        </ul>
      )}
      <SpectraPrompt ids={dyes} />
    </div>
  )
}
