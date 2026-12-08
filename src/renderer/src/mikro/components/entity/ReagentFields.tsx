import { CreatableListSearchField } from '@/core/forms/CreatableListSearchField'
import { CreateableSearchField } from '@/core/forms/CreateableSearchField'
import { Button } from '@/core/ui/button'
import { Input } from '@/core/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/core/ui/select'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { useCallback, useState } from 'react'
import { useFormContext } from 'react-hook-form'
import {
  KindCategory,
  useEnsureEntityKindMutation,
  useEntityKindOptionsLazyQuery,
  useFluorophoreOptionsLazyQuery
} from '../../api/graphql'
import { behavioursOf } from './behaviours'
import { FLUOROPHORES, type FluorophorePreset, nm, presetOf } from './fluorophores'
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

/** Search kinds that glow; typing a known dye (AF488, DAPI, mCherry…) makes it with its peaks. */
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
          `No peaks known for "${label}": add it under "New fluorophore" with its peaks`
        )
      return ensureFluorophore(preset)
    },
    [ensureFluorophore]
  )
  return { search, create }
}

/** A fluorophore the presets don't know: name and peaks, made on the spot and picked into `name`. */
const NewFluorophore = ({ name }: { name: string }) => {
  const form = useFormContext()
  const ensureFluorophore = useEnsureFluorophore()
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [excitation, setExcitation] = useState('')
  const [emission, setEmission] = useState('')
  const [error, setError] = useState<string>()
  if (!open)
    return (
      <button
        type="button"
        className="justify-self-start text-xs text-muted-foreground hover:underline"
        onClick={() => setOpen(true)}
      >
        Not listed? New fluorophore…
      </button>
    )
  const add = async () => {
    const em = Number(emission)
    if (!label.trim() || !Number.isFinite(em) || em <= 0)
      return setError('A name and an emission peak (nm)')
    try {
      const id = await ensureFluorophore({
        label: label.trim(),
        excitation: excitation ? Number(excitation) : null,
        emission: em
      })
      form.setValue(name, id, { shouldDirty: true })
      setOpen(false)
      setError(undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <div className="grid gap-1">
      <div className="grid grid-cols-[1fr_6rem_6rem_auto] items-center gap-2">
        <Input
          className="h-8"
          placeholder="Name (CF640R)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Input
          className="h-8"
          placeholder="Ex nm"
          inputMode="numeric"
          value={excitation}
          onChange={(e) => setExcitation(e.target.value)}
        />
        <Input
          className="h-8"
          placeholder="Em nm"
          inputMode="numeric"
          value={emission}
          onChange={(e) => setEmission(e.target.value)}
        />
        <Button type="button" size="sm" variant="outline" onClick={add}>
          Add
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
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
        description={
          description ??
          'The fluorophore conjugated to it. Typing a known one (AF488, Cy3, mCherry…) makes it with its peaks.'
        }
        search={fluorophores.search}
        create={fluorophores.create}
      />
      <NewFluorophore name={name} />
    </div>
  )
}

export const KindRefField = ({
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
    <CreateableSearchField
      name={name}
      label={label}
      description={description}
      search={kinds.search}
      create={kinds.create}
    />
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
    <StringField name="excitationPeak" label="Excitation peak" placeholder="358 nm" />
    <StringField
      name="emissionPeak"
      label="Emission peak"
      placeholder="461 nm"
      description={description}
    />
  </div>
)

/** Fill a dye from the presets: its name, peaks and what it binds. */
export const DyePresetSelect = ({ onPick }: { onPick: (preset: FluorophorePreset) => void }) => (
  <Select onValueChange={(key) => onPick(FLUOROPHORES.find((p) => p.key === key)!)}>
    <SelectTrigger className="h-8">
      <SelectValue placeholder="Fill from a known dye or fluorescent protein…" />
    </SelectTrigger>
    <SelectContent>
      {FLUOROPHORES.map((p) => (
        <SelectItem key={p.key} value={p.key}>
          {p.label}
          <span className="ml-2 text-xs text-muted-foreground">
            {p.excitation}/{p.emission} nm{p.binds ? ` · binds ${p.binds}` : ''}
          </span>
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
)

export const BINDS_HINT =
  'By affinity: MAP2 for a primary, Chicken IgG for an anti-chicken secondary, DNA for DAPI, biotin for streptavidin.'
export const BEARS_HINT =
  "Covalently, as part of itself: a conjugate's dye (AF488), an antibody's species IgG, a biotin tag."
export const HOST_HINT = 'The species it was raised in: it bears that IgG, which a secondary against it binds.'
