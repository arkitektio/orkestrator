import { type BehaviourInput, BehaviourType, type DetailEntityKindFragment, ParameterType } from '../../api/graphql'

type Facts = {
  binds?: readonly string[]
  bears?: readonly string[]
  excitation?: string | null
  emission?: string | null
}

/** A kind's behaviours from the reagent form's facts: what it binds and bears, and its one fluorescence. */
export const behavioursOf = ({ binds = [], bears = [], excitation, emission }: Facts): BehaviourInput[] => [
  ...binds.map((id) => ({ binds: id })),
  ...bears.map((id) => ({ bears: id })),
  ...(emission ? [{ fluoresces: { excitation: excitation || undefined, emission } }] : [])
]

export const fluorescencesOf = (kind: Pick<DetailEntityKindFragment, 'behaviours'>) =>
  kind.behaviours.filter((b) => b.type === BehaviourType.Fluoresces && !b.perEntity)

type Behaviour = Pick<
  DetailEntityKindFragment['behaviours'][number],
  'type' | 'target' | 'excitation' | 'emission' | 'perEntity' | 'attribute' | 'expiresOn'
> & { relation?: { id: string; label: string } | null; storageConditions?: { temperature?: number | null; note?: string | null } | null }
type Behaviours = { behaviours: readonly Behaviour[] }

/** Whether a kind has a behaviour of this type, the same for every one or each its own. */
export const hasBehaviour = (kind: { behaviours: readonly { type: BehaviourType }[] }, type: BehaviourType) =>
  kind.behaviours.some((b) => b.type === type)

/** The relation types each of a kind's entities relates by, to entities of its own. */
export const eachRelations = <R extends { id: string }>(kind: { behaviours: readonly { type: BehaviourType; perEntity: boolean; relation?: R | null }[] }): R[] =>
  kind.behaviours.flatMap((b) => (b.type === BehaviourType.Relates && b.perEntity && b.relation ? [b.relation] : []))

/** The column holding what each of a kind's entities does of its own (`type`), if it is different for each. */
export const markedColumn = (
  kind: { behaviours: readonly { type: BehaviourType; attribute?: string | null }[] },
  type: BehaviourType
): string | undefined => kind.behaviours.find((b) => b.type === type && b.attribute)?.attribute ?? undefined

/** A behaviour that can be different for each entity in a column of its own: not RELATES (each one's relations are its own), not STORABLE (where each one is, is its placement). */
export type ColumnBehaviour = Exclude<BehaviourType, BehaviourType.Relates | BehaviourType.Storable>

/** The column type a behaviour different for each entity marks. */
export const COLUMN_TYPE: Record<ColumnBehaviour, ParameterType> = {
  [BehaviourType.Fluoresces]: ParameterType.Peaks,
  [BehaviourType.Binds]: ParameterType.Kinds,
  [BehaviourType.Bears]: ParameterType.Kinds,
  [BehaviourType.Expires]: ParameterType.Date
}

/** The column a behaviour different for each one declares, unless an existing one is picked (mikro's DEFAULT_COLUMNS). */
export const DEFAULT_COLUMN: Record<ColumnBehaviour, string> = {
  [BehaviourType.Fluoresces]: 'peaks',
  [BehaviourType.Binds]: 'binds',
  [BehaviourType.Bears]: 'bears',
  [BehaviourType.Expires]: 'expires_on'
}

const inputOf = (b: Behaviour): BehaviourInput[] => {
  if (b.type === BehaviourType.Relates) {
    if (!b.relation) return []
    if (b.perEntity) return [{ each: { type: b.type, relation: b.relation.id } }]
    return b.target ? [{ relates: { relation: b.relation.id, target: b.target.id } }] : []
  }
  if (b.perEntity) return [{ each: { type: b.type, attribute: b.attribute ?? undefined } }]
  if (b.type === BehaviourType.Fluoresces)
    return b.emission ? [{ fluoresces: { emission: b.emission, excitation: b.excitation ?? undefined } }] : []
  if (b.type === BehaviourType.Expires) return b.expiresOn ? [{ expires: b.expiresOn }] : []
  if (b.type === BehaviourType.Storable)
    return [{ storable: { temperature: b.storageConditions?.temperature ?? undefined, note: b.storageConditions?.note ?? undefined } }]
  if (!b.target) return []
  return [b.type === BehaviourType.Binds ? { binds: b.target.id } : { bears: b.target.id }]
}

/**
 * What the reagent form does not edit (those different for each entity, an
 * expiry for every one, how it relates, how it is stored), as inputs. A form that rewrites what a
 * kind binds, bears and fluoresces adds these, or the save would drop them.
 */
export const keptInputsOf = (kind: Behaviours): BehaviourInput[] =>
  kind.behaviours
    .filter((b) => b.perEntity || b.type === BehaviourType.Expires || b.type === BehaviourType.Relates || b.type === BehaviourType.Storable)
    .flatMap(inputOf)

/** What a kind does, as the input that says it again: `updateEntityKind` replaces the list, so an edit sends what it keeps. */
export const behaviourInputsOf = (kind: Behaviours): BehaviourInput[] => kind.behaviours.flatMap(inputOf)

const WORD: Record<BehaviourType, string> = {
  [BehaviourType.Fluoresces]: 'fluoresces',
  [BehaviourType.Binds]: 'binds',
  [BehaviourType.Bears]: 'bears',
  [BehaviourType.Expires]: 'expires',
  [BehaviourType.Relates]: 'relates',
  [BehaviourType.Storable]: 'is stored'
}

/** Its behaviours with one more; one it already has is refused, saying so. */
export const withBehaviour = (kind: Behaviours & { label: string }, added: BehaviourInput): BehaviourInput[] => {
  const kept = behaviourInputsOf(kind)
  const has = kind.behaviours.find((b) =>
    added.each?.type === BehaviourType.Relates ? b.perEntity && b.relation?.id === added.each.relation
    : added.relates ? !b.perEntity && b.relation?.id === added.relates.relation && b.target?.id === added.relates.target
    : added.each ? b.perEntity && b.type === added.each.type
    : b.perEntity ? false
    : added.binds ? b.type === BehaviourType.Binds && b.target?.id === added.binds
    : added.bears ? b.type === BehaviourType.Bears && b.target?.id === added.bears
    : added.expires ? b.type === BehaviourType.Expires
    : added.storable ? b.type === BehaviourType.Storable
    : b.type === BehaviourType.Fluoresces && b.emission === added.fluoresces?.emission && (b.excitation ?? null) === (added.fluoresces?.excitation ?? null)
  )
  if (has) {
    const what =
      has.type === BehaviourType.Relates
        ? `${has.relation?.label.toLowerCase()} ${has.perEntity ? 'entities of each its own' : has.target?.label}`
      : has.perEntity ? `${WORD[has.type]} each its own (in ${has.attribute})`
      : has.type === BehaviourType.Fluoresces ? `fluoresces at ${has.emission}`
      : has.type === BehaviourType.Expires ? `expires, on ${has.expiresOn}`
      : has.type === BehaviourType.Storable ? 'is stored'
      : `${WORD[has.type]} ${has.target?.label}`
    throw new Error(`${kind.label} already ${what}.`)
  }
  return [...kept, added]
}
