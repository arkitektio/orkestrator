import {
  BehaviourType,
  type CodingKindFragment,
  type DnaCarrierFragment,
  type KindRefFragment,
  type MadeKindFragment
} from '../../../api/graphql'
import { toNanometers, wavelengthToColor } from '../../lightpath/lightPathModel'

/**
 * DNA as it is drawn: the promoter, and what is made behind it. Nothing here
 * says where it is made: a promoter is what was built, not where it is active.
 */

/** One protein in what is made: a fusion protein has several. */
export type Part = { id: string; label: string; emission: number | null }

/** One product of a stretch of DNA, with what is in front of it. */
export type Cassette = {
  id: string
  product: KindRefFragment
  parts: Part[]
  promoter: KindRefFragment | null
  needs: readonly KindRefFragment[]
}

export type Dna = { kind: KindRefFragment; cassettes: Cassette[] }

type Glowing = { behaviours: readonly { type: BehaviourType; emission?: string | null; attribute?: string | null }[] }

const emissionOf = ({ behaviours }: Glowing): number | null => {
  const said = behaviours.find(({ type, attribute }) => type === BehaviourType.Fluoresces && !attribute)
  return toNanometers(said?.emission)
}

/** What a product is made up of: the parts it carries, or itself where none is said. */
export const partsOf = (product: MadeKindFragment): Part[] => {
  const own = emissionOf(product)
  const carried = product.bears.map((kind) => ({ id: kind.id, label: kind.label, emission: emissionOf(kind) }))
  // One that glows itself (a sensor made of a GFP) is not taken apart.
  return carried.length > 0 && own === null ? carried : [{ id: product.id, label: product.label, emission: own }]
}

export const cassettesOf = (kind: CodingKindFragment): Cassette[] =>
  kind.behaviours.flatMap((b) =>
    b.type === BehaviourType.Encodes && b.target
      ? [{ id: b.id, product: b.target, parts: partsOf(b.target), promoter: b.promoter ?? null, needs: b.needs }]
      : []
  )

/** The DNA in a kind: itself, or what it carries, each once. */
export const dnaIn = (kind: DnaCarrierFragment): Dna[] => {
  const found = new Map<string, Dna>()
  for (const one of [kind, ...kind.bears, ...kind.bears.flatMap(({ bears }) => bears)]) {
    const cassettes = cassettesOf(one)
    if (cassettes.length > 0) found.set(one.id, { kind: one, cassettes })
  }
  return [...found.values()]
}

/** The products of some DNA and their parts, by id: a mouse said to carry one of these carries it through the DNA. */
export const madeBy = (dna: readonly Dna[]): Set<string> =>
  new Set(dna.flatMap(({ cassettes }) => cassettes.flatMap(({ product, parts }) => [product.id, ...parts.map(({ id }) => id)])))

/** "Camk2a-Cre", as such a line is spoken of. */
export const dnaName = (cassettes: readonly { promoter?: { label: string } | null; product?: { label: string } | null }[]): string =>
  cassettes
    .flatMap(({ promoter, product }) => (product ? [[promoter?.label, product.label].filter(Boolean).join('-')] : []))
    .join('-P2A-')

export const partColor = ({ emission }: Part): string | null => (emission === null ? null : wavelengthToColor(emission))
