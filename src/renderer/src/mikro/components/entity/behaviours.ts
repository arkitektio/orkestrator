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
