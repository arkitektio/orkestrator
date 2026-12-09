import { CreatableListSearchField } from '@/core/forms/CreatableListSearchField'
import { CreateableSearchField } from '@/core/forms/CreateableSearchField'
import { reportError } from '@/core/notify/reportError'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { useCallback } from 'react'
import { useFormContext } from 'react-hook-form'
import {
  type KindCandidateFragment,
  KindCategory,
  KindSource,
  useEnsureEntityKindMutation,
  useEntityKindOptionsLazyQuery,
  useFluorophoreOptionsLazyQuery
} from '../../api/graphql'
import { behavioursOf } from './behaviours'
import { FindInDatabase } from './DatabaseSearch'
import { type FluorophorePreset, nm, presetOf } from './fluorophores'
import { SOURCE_LABEL } from './reagentTypes'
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
          variables: { input: { key: kindKeyOf(binds), label: binds } }
        })
        bound = data?.ensureEntityKind.id
      }
      const { data } = await ensure({
        variables: {
          input: {
            key,
            label,
            // A dye that binds by itself (DAPI) is used in stains; a bare fluorophore (AF488) is borne.
            category: binds ? KindCategory.Reagent : KindCategory.Other,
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
          `No peaks known for "${label}": find it in FPbase below, so it comes with its peaks`
        )
      return ensureFluorophore(preset)
    },
    [ensureFluorophore]
  )
  return { search, create }
}

/**
 * Make (or find) the kind a database entry names, with the facts it brings: its
 * accession, its peaks, its structure. An existing kind gains the entry.
 */
export const useEnsureFromCandidate = () => {
  const [ensure] = useEnsureEntityKindMutation({ refetchQueries: ['GetEntityKinds'] })
  return useCallback(
    async (candidate: KindCandidateFragment, category?: KindCategory) => {
      const key = kindKeyOf(candidate.label)
      if (!key) throw new Error(`No name to call it by: ${JSON.stringify(candidate.label)}`)
      const { data } = await ensure({
        variables: {
          input: {
            key,
            label: candidate.label,
            category,
            identifiers: [{ source: candidate.source, accession: candidate.accession }],
            behaviours: behavioursOf({ excitation: candidate.excitationPeak, emission: candidate.emissionPeak }),
            smiles: candidate.smiles ?? undefined
          }
        }
      })
      if (!data) throw new Error(`${candidate.label} wasn't made`)
      return data.ensureEntityKind.id
    },
    [ensure]
  )
}

/** Under a kind field: find the thing in a public database, make its kind and pick it into `name`. */
const PickFromDatabase = ({
  name,
  source,
  children
}: {
  name: string
  source: KindSource
  children?: React.ReactNode
}) => {
  const form = useFormContext()
  const ensureFromCandidate = useEnsureFromCandidate()
  return (
    <FindInDatabase
      source={source}
      onPick={async (candidate) => {
        try {
          form.setValue(name, await ensureFromCandidate(candidate), { shouldDirty: true })
        } catch (error) {
          reportError(error, `Couldn't take ${candidate.label} from ${SOURCE_LABEL[source]}`)
        }
      }}
    >
      {children}
    </FindInDatabase>
  )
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
      <PickFromDatabase name={name} source={KindSource.Fpbase}>
        Not listed? Find it in FPbase
      </PickFromDatabase>
    </div>
  )
}

export const KindRefField = ({
  name,
  label,
  description,
  placeholder,
  database
}: {
  name: string
  label: string
  description?: string
  placeholder?: string
  /** Given, the field offers to find the thing in that database. */
  database?: KindSource
}) => {
  const kinds = useKindPicker()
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
      {database && <PickFromDatabase name={name} source={database} />}
    </div>
  )
}

/** Several kinds, searched or typed new: what a kind binds, or bears. */
export const KindListField = ({
  name,
  label,
  description
}: {
  name: string
  label: string
  description: string
}) => {
  const kinds = useKindPicker()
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
  const create = useKindPicker().create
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

export const BINDS_HINT =
  'By affinity: MAP2 for a primary, Chicken IgG for an anti-chicken secondary, DNA for DAPI, biotin for streptavidin.'
export const BEARS_HINT =
  "Covalently, as part of itself: a conjugate's dye (AF488), an antibody's species IgG, a biotin tag."
export const HOST_HINT = 'The species it was raised in: it bears that IgG, which a secondary against it binds.'
