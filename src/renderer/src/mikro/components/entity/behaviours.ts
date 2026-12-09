import { type BehaviourInput, BehaviourType, type DetailEntityKindFragment } from '../../api/graphql'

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
  kind.behaviours.filter((b) => b.type === BehaviourType.Fluoresces)

type Behaviours = { behaviours: readonly Pick<DetailEntityKindFragment['behaviours'][number], 'type' | 'target' | 'excitation' | 'emission'>[] }

/** Whether a kind has a behaviour of this type: EXPIRES, CARRIES give each of its entities a field. */
export const hasBehaviour = (kind: { behaviours: readonly { type: BehaviourType }[] }, type: BehaviourType) =>
  kind.behaviours.some((b) => b.type === type)

/**
 * The behaviours that give each entity a field (EXPIRES, CARRIES), as inputs.
 * A form that rewrites what a kind does (binds, bears, fluoresces) adds these,
 * or the save would drop them.
 */
export const entityFieldInputsOf = (kind: { behaviours: readonly { type: BehaviourType }[] }): BehaviourInput[] => [
  ...(hasBehaviour(kind, BehaviourType.Expires) ? [{ expires: true }] : []),
  ...(hasBehaviour(kind, BehaviourType.Carries) ? [{ carries: true }] : [])
]

/** What a kind does, as the input that says it again: `updateEntityKind` replaces the list, so an edit sends what it keeps. */
export const behaviourInputsOf = (kind: Behaviours): BehaviourInput[] => [
  ...kind.behaviours.flatMap((b): BehaviourInput[] => {
    if (b.type === BehaviourType.Fluoresces)
      return b.emission ? [{ fluoresces: { emission: b.emission, excitation: b.excitation ?? undefined } }] : []
    if (!b.target) return []
    return [b.type === BehaviourType.Binds ? { binds: b.target.id } : { bears: b.target.id }]
  }),
  ...entityFieldInputsOf(kind)
]

/** Its behaviours with one more; one it already has is refused, saying so. */
export const withBehaviour = (kind: Behaviours & { label: string }, added: BehaviourInput): BehaviourInput[] => {
  const kept = behaviourInputsOf(kind)
  const has = kind.behaviours.find((b) =>
    added.binds ? b.type === BehaviourType.Binds && b.target?.id === added.binds
    : added.bears ? b.type === BehaviourType.Bears && b.target?.id === added.bears
    : added.expires ? b.type === BehaviourType.Expires
    : added.carries ? b.type === BehaviourType.Carries
    : b.type === BehaviourType.Fluoresces && b.emission === added.fluoresces?.emission && (b.excitation ?? null) === (added.fluoresces?.excitation ?? null)
  )
  if (has) {
    const what =
      has.type === BehaviourType.Fluoresces ? `fluoresces at ${has.emission}`
      : has.type === BehaviourType.Expires ? 'expires'
      : has.type === BehaviourType.Carries ? 'carries kinds of its own'
      : `${has.type === BehaviourType.Binds ? 'binds' : 'carries'} ${has.target?.label}`
    throw new Error(`${kind.label} already ${what}.`)
  }
  return [...kept, added]
}
