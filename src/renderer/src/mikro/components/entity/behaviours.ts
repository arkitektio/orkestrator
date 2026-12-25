import { BarcodeSymbology, type BehaviourInput, BehaviourType, type DetailEntityKindFragment, ParameterType } from '../../api/graphql'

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

export const stainingsOf = (kind: Pick<DetailEntityKindFragment, 'behaviours'>) =>
  kind.behaviours.filter((b) => b.type === BehaviourType.Stains && !b.perEntity)

/** Where a kind can be ordered: one offer per vendor (pack). */
export const offersOf = (kind: Pick<DetailEntityKindFragment, 'behaviours'>) =>
  kind.behaviours.flatMap((b) => (b.type === BehaviourType.Orderable && b.offer ? [b.offer] : []))

/** "Abcam ab150169 · 500 µg". */
export const offerText = (offer: Offer) => [[offer.vendor, offer.catalogNumber].filter(Boolean).join(' '), offer.packSize].filter(Boolean).join(' · ')

type Behaviour = Pick<
  DetailEntityKindFragment['behaviours'][number],
  'type' | 'target' | 'excitation' | 'emission' | 'perEntity' | 'attribute' | 'expiresOn'
> & Partial<Pick<DetailEntityKindFragment['behaviours'][number], 'absorbance' | 'stainVector'>> & { relation?: { id: string; label: string } | null; storageConditions?: { temperature?: number | null; note?: string | null } | null; offer?: Offer | null; barcodeSymbology?: BarcodeSymbology | null; promoter?: { id: string } | null; needs?: readonly { id: string }[] }
type Offer = { vendor: string; catalogNumber?: string | null; packSize?: string | null; url?: string | null }
type Behaviours = { behaviours: readonly Behaviour[] }

/** The sort of code a BARCODED kind's entities carry. */
export const symbologyText = (symbology: BarcodeSymbology | null | undefined) => (symbology === BarcodeSymbology.Qr ? 'QR code' : 'Data Matrix')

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

/** A behaviour that can be different for each entity in a column of its own: not RELATES (each one's relations are its own), not STORABLE (where each one is, is its placement), not ORDERABLE (one offer per vendor), not IDENTIFIABLE (identities are held apart, never a column), not BARCODED (each one's code is its tag), not ENCODES (all of one DNA encodes the same; another DNA is another kind). */
export type ColumnBehaviour = Exclude<
  BehaviourType,
  BehaviourType.Relates | BehaviourType.Storable | BehaviourType.Orderable | BehaviourType.Identifiable | BehaviourType.Barcoded | BehaviourType.Encodes
>

/** The column type a behaviour different for each entity marks. */
export const COLUMN_TYPE: Record<ColumnBehaviour, ParameterType> = {
  [BehaviourType.Fluoresces]: ParameterType.Peaks,
  [BehaviourType.Stains]: ParameterType.Stain,
  [BehaviourType.Binds]: ParameterType.Kinds,
  [BehaviourType.Bears]: ParameterType.Kinds,
  [BehaviourType.Expires]: ParameterType.Date,
  [BehaviourType.Quantified]: ParameterType.Float
}

/** The column a behaviour different for each one declares, unless an existing one is picked (mikro's DEFAULT_COLUMNS). */
export const DEFAULT_COLUMN: Record<ColumnBehaviour, string> = {
  [BehaviourType.Fluoresces]: 'peaks',
  [BehaviourType.Stains]: 'stain',
  [BehaviourType.Binds]: 'binds',
  [BehaviourType.Bears]: 'bears',
  [BehaviourType.Expires]: 'expires_on',
  [BehaviourType.Quantified]: 'amount'
}

/** What a stretch of DNA encodes, as its input; what is not known of it is left out. */
export const encodesInputOf = ({ product, promoter, needs }: { product: string; promoter?: string | null; needs?: readonly string[] | null }): BehaviourInput => ({
  encodes: { product, promoter: promoter || undefined, needs: needs?.length ? [...needs] : undefined }
})

const inputOf = (b: Behaviour): BehaviourInput[] => {
  if (b.type === BehaviourType.Relates) {
    if (!b.relation) return []
    if (b.perEntity) return [{ each: { type: b.type, relation: b.relation.id } }]
    return b.target ? [{ relates: { relation: b.relation.id, target: b.target.id } }] : []
  }
  if (b.perEntity) return [{ each: { type: b.type, attribute: b.attribute ?? undefined } }]
  if (b.type === BehaviourType.Fluoresces)
    return b.emission ? [{ fluoresces: { emission: b.emission, excitation: b.excitation ?? undefined } }] : []
  if (b.type === BehaviourType.Stains)
    return b.absorbance || b.stainVector ? [{ stains: { absorbance: b.absorbance ?? undefined, vector: b.stainVector ?? undefined } }] : []
  if (b.type === BehaviourType.Expires) return b.expiresOn ? [{ expires: b.expiresOn }] : []
  if (b.type === BehaviourType.Storable)
    return [{ storable: { temperature: b.storageConditions?.temperature ?? undefined, note: b.storageConditions?.note ?? undefined } }]
  if (b.type === BehaviourType.Orderable)
    return b.offer
      ? [{ orderable: { vendor: b.offer.vendor, catalogNumber: b.offer.catalogNumber ?? undefined, packSize: b.offer.packSize ?? undefined, url: b.offer.url ?? undefined } }]
      : []
  if (b.type === BehaviourType.Barcoded) return [{ barcoded: { symbology: b.barcodeSymbology ?? BarcodeSymbology.DataMatrix } }]
  if (!b.target) return []
  if (b.type === BehaviourType.Encodes) return [encodesInputOf({ product: b.target.id, promoter: b.promoter?.id, needs: b.needs?.map(({ id }) => id) })]
  return [b.type === BehaviourType.Binds ? { binds: b.target.id } : { bears: b.target.id }]
}

/**
 * What the reagent form does not edit (those different for each entity, how it
 * stains, an expiry for every one, how it relates, how it is stored, where it is ordered, its barcodes, what it encodes), as inputs. A form that rewrites what a
 * kind binds, bears and fluoresces adds these, or the save would drop them.
 */
export const keptInputsOf = (kind: Behaviours): BehaviourInput[] =>
  kind.behaviours
    .filter((b) => b.perEntity || b.type === BehaviourType.Stains || b.type === BehaviourType.Expires || b.type === BehaviourType.Relates || b.type === BehaviourType.Storable || b.type === BehaviourType.Orderable || b.type === BehaviourType.Barcoded || b.type === BehaviourType.Encodes)
    .flatMap(inputOf)

/** What a kind does, as the input that says it again: `updateEntityKind` replaces the list, so an edit sends what it keeps. */
export const behaviourInputsOf = (kind: Behaviours): BehaviourInput[] => kind.behaviours.flatMap(inputOf)

const WORD: Record<BehaviourType, string> = {
  [BehaviourType.Fluoresces]: 'fluoresces',
  [BehaviourType.Stains]: 'stains',
  [BehaviourType.Binds]: 'binds',
  [BehaviourType.Bears]: 'bears',
  [BehaviourType.Expires]: 'expires',
  [BehaviourType.Relates]: 'relates',
  [BehaviourType.Storable]: 'is stored',
  [BehaviourType.Orderable]: 'is ordered',
  [BehaviourType.Quantified]: 'is counted',
  [BehaviourType.Identifiable]: 'is identifiable',
  [BehaviourType.Barcoded]: 'has barcodes',
  [BehaviourType.Encodes]: 'encodes'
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
    : added.barcoded ? b.type === BehaviourType.Barcoded
    // Under another promoter it is another one; with other needs it is this one, said differently.
    : added.encodes ? b.type === BehaviourType.Encodes && b.target?.id === added.encodes.product && (b.promoter?.id ?? null) === (added.encodes.promoter ?? null)
    : added.orderable ? b.type === BehaviourType.Orderable && b.offer?.vendor === added.orderable.vendor.trim() && (b.offer?.catalogNumber ?? '') === (added.orderable.catalogNumber?.trim() ?? '') && (b.offer?.packSize ?? '') === (added.orderable.packSize?.trim() ?? '')
    : added.stains ? b.type === BehaviourType.Stains
    : b.type === BehaviourType.Fluoresces && b.emission === added.fluoresces?.emission && (b.excitation ?? null) === (added.fluoresces?.excitation ?? null)
  )
  if (has) {
    const what =
      has.type === BehaviourType.Relates
        ? `${has.relation?.label.toLowerCase()} ${has.perEntity ? 'entities of each its own' : has.target?.label}`
      : has.perEntity ? `${WORD[has.type]} each its own (in ${has.attribute})`
      : has.type === BehaviourType.Fluoresces ? `fluoresces at ${has.emission}`
      : has.type === BehaviourType.Stains ? 'stains; change how on its schema page'
      : has.type === BehaviourType.Expires ? `expires, on ${has.expiresOn}`
      : has.type === BehaviourType.Storable ? 'is stored'
      : has.type === BehaviourType.Barcoded ? 'has barcodes; change their sort on its schema page'
      : has.type === BehaviourType.Orderable && has.offer ? `is ordered as ${offerText(has.offer)}`
      : `${WORD[has.type]} ${has.target?.label}`
    throw new Error(`${kind.label} already ${what}.`)
  }
  return [...kept, added]
}
