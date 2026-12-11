import { CreatableListSearchField } from '@/core/forms/CreatableListSearchField'
import { CreateableSearchField } from '@/core/forms/CreateableSearchField'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { useCallback } from 'react'
import {
  KindCategory,
  useEnsureEntityKindMutation,
  useEntityKindOptionsLazyQuery,
  useFluorophoreOptionsLazyQuery
} from '../../api/graphql'
import { behavioursOf } from './behaviours'
import { type FluorophorePreset, nm, presetOf } from './fluorophores'
import { kindKeyOf } from './mentionTargets'
import { useKindPicker } from './pickers'

type SearchArgs = { search?: string; values?: (string | number)[] }

/** Make (or find) a fluorophore kind with its peaks; a known dye also gets what it binds. */
export const useEnsureFluorophore = () => {
  const [ensure] = useEnsureEntityKindMutation({ refetchQueries: ['GetEntityKinds'] })
  return useCallback(
    async ({
      label,
      excitation,
      emission,
      binds,
      key = kindKeyOf(label)
    }: Omit<FluorophorePreset, 'key' | 'excitation'> & {
      key?: string
      excitation: number | null
    }) => {
      if (!key) throw new Error(`Name the fluorophore with letters: ${JSON.stringify(label)}`)
      let bound: string | undefined
      if (binds) {
        const { data } = await ensure({
          variables: { input: { key: kindKeyOf(binds), label: binds, category: KindCategory.Structure } }
        })
        bound = data?.ensureEntityKind.id
      }
      const { data } = await ensure({
        variables: {
          input: {
            key,
            label,
            category: KindCategory.Reagent,
            behaviours: behavioursOf({
              binds: bound ? [bound] : [],
              excitation: excitation == null ? undefined : nm(excitation),
              emission: nm(emission)
            })
          }
        }
      })
      if (!data) throw new Error(`${label} wasn't made`)
      return data.ensureEntityKind.id
    },
    [ensure]
  )
}

/** Search kinds that fluoresce; typing a known dye (AF488, DAPI, mCherry…) makes it with its peaks. */
export const useFluorophorePicker = () => {
  const [searchFluorophores] = useFluorophoreOptionsLazyQuery()
  const ensureFluorophore = useEnsureFluorophore()
  const search = useCallback(
    async ({ search, values }: SearchArgs) => {
      const { data, error } = await searchFluorophores({
        variables: { search, values: values?.map(String) }
      })
      if (error) throw error
      return data?.options ?? []
    },
    [searchFluorophores]
  )
  const create = useCallback(
    async (label: string) => {
      const preset = presetOf(label)
      if (!preset)
        throw new Error(
          `No peaks known for "${label}": make it a reagent of its own and add where it fluoresces (Suggest finds it)`
        )
      return ensureFluorophore(preset)
    },
    [ensureFluorophore]
  )
  return { search, create }
}

export const FluorophoreField = ({
  name = 'fluorophore',
  label = 'Carries',
  description
}: {
  name?: string
  label?: string
  description?: string
}) => {
  const fluorophores = useFluorophorePicker()
  return (
    <div className="grid gap-1">
      <CreateableSearchField
        name={name}
        label={label}
        placeholder="Nothing"
        description={description}
        search={fluorophores.search}
        create={fluorophores.create}
      />
    </div>
  )
}

export const KindRefField = ({
  name,
  label,
  description,
  placeholder,
  category
}: {
  name: string
  label: string
  description?: string
  placeholder?: string
  /** What a kind typed new here is made as. */
  category: KindCategory
}) => {
  const kinds = useKindPicker(category)
  return (
    <div className="grid gap-1">
      <CreateableSearchField
        name={name}
        label={label}
        description={description}
        placeholder={placeholder}
        search={kinds.search}
        create={kinds.create}
      />
    </div>
  )
}

/** Several kinds, searched or typed new: what a kind binds, or bears. */
export const KindListField = ({
  name,
  label,
  description,
  category
}: {
  name: string
  label: string
  description: string
  /** What a kind typed new here is made as. */
  category: KindCategory
}) => {
  const kinds = useKindPicker(category)
  return (
    <CreatableListSearchField
      name={name}
      label={label}
      description={description}
      search={kinds.search}
      create={kinds.create}
    />
  )
}

/** The IgG kind of a species ("Chicken" → "Chicken IgG"): what an antibody raised in it bears, and a secondary against it binds. */
export const useIgGOf = () => {
  const [lookup] = useEntityKindOptionsLazyQuery()
  const create = useKindPicker(KindCategory.Structure).create
  return useCallback(
    async (species: string) => {
      const { data } = await lookup({ variables: { values: [species] } })
      const label = data?.options.find((o) => o.value === species)?.label
      if (!label) throw new Error(`No kind ${species}`)
      return String(await create(`${label} IgG`))
    },
    [lookup, create]
  )
}

export const PeakFields = ({ description }: { description?: string }) => (
  <div className="grid grid-cols-2 gap-3">
    <StringField name="excitationPeak" label="Excited at" placeholder="358 nm" />
    <StringField name="emissionPeak" label="Fluoresces at" placeholder="461 nm" description={description} />
  </div>
)

/** One vendor's offer: `vendor`, `catalogNumber`, `packSize`, `url` under `prefix`. */
export const OfferFields = ({ prefix = '' }: { prefix?: string }) => (
  <div className="grid gap-3 sm:grid-cols-2">
    <StringField name={`${prefix}vendor`} label="Vendor" placeholder="Abcam" />
    <StringField name={`${prefix}catalogNumber`} label="Catalogue number" placeholder="ab150169" />
    <StringField name={`${prefix}packSize`} label="Pack size" placeholder="500 µg" />
    <StringField name={`${prefix}url`} label="Shop page" placeholder="https://…" />
  </div>
)

export const BINDS_HINT =
  'By affinity: MAP2 for a primary, Chicken IgG for an anti-chicken secondary, DNA for DAPI, biotin for streptavidin.'
export const BEARS_HINT =
  "Covalently, as part of itself: a conjugate's dye (AF488), an antibody's species IgG, a biotin tag."
export const HOST_HINT = 'The species it was raised in: it bears that IgG, which a secondary against it binds.'
