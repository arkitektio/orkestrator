import { Button } from '@/core/ui/button'
import { Plus, X } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import {
  BehaviourType,
  KindCategory,
  type MadeKindFragment,
  useEnsureEntityKindMutation,
  useKindsDnaLazyQuery,
  useKindsDnaQuery
} from '../../../api/graphql'
import { encodesInputOf } from '../behaviours'
import { CreateableSearchField } from '@/core/forms/CreateableSearchField'
import { presetOf } from '../fluorophores'
import { useKindPicker } from '../pickers'
import { KindListField, KindRefField, useEnsureFluorophore } from '../ReagentFields'
import { DnaCard } from './CassetteView'
import { type Cassette, partsOf } from './dna'

/** One product as the form holds it: kinds by id. `parts` is asked for a fusion protein that has none yet. */
export type Construct = { promoter: string | null; product: string | null; parts: string[]; needs: string[] }

export const blankConstruct = (): Construct => ({ promoter: null, product: null, parts: [], needs: [] })

/** What a form with `constructs` holds, looked up: what each product is, and how it is drawn. */
export const useConstructs = (constructs: readonly Construct[]) => {
  const ids = useMemo(
    () => [...new Set(constructs.flatMap(({ promoter, product, parts, needs }) => [promoter, product, ...parts, ...needs]))].filter((id): id is string => !!id).sort(),
    [constructs]
  )
  // While the next one is looked up, the drawing keeps the last.
  const { data, previousData } = useKindsDnaQuery({ variables: { ids }, skip: ids.length === 0 })
  return useMemo(() => {
    const known = new Map<string, MadeKindFragment>((data ?? previousData)?.entityKinds.map((kind) => [kind.id, kind]))
    const cassettes = constructs.flatMap(({ promoter, product, parts, needs }, i): Cassette[] => {
      const made = product ? known.get(product) : undefined
      if (!made) return []
      const added = parts.flatMap((id) => known.get(id) ?? [])
      return [
        {
          id: String(i),
          product: made,
          parts: added.length > 0 ? added.flatMap(partsOf) : partsOf(made),
          promoter: (promoter && known.get(promoter)) || null,
          needs: needs.flatMap((id) => known.get(id) ?? [])
        }
      ]
    })
    return { known, cassettes }
  }, [data, previousData, constructs])
}

/** Whether a product may be a fusion protein nobody took apart yet: it neither glows nor carries anything. */
const mayBeFusion = (made: MadeKindFragment | undefined) =>
  !!made && made.bears.length === 0 && !made.behaviours.some(({ type }) => type === BehaviourType.Fluoresces || type === BehaviourType.Encodes)

/** What is made from DNA: a protein on record, or typed new; a known fluorescent one comes with its peaks. */
export const ProductField = ({ name, label = 'Makes' }: { name: string; label?: string }) => {
  const { search, create } = useKindPicker(KindCategory.Structure)
  const ensureFluorophore = useEnsureFluorophore()
  const make = useCallback(
    async (typed: string) => {
      const preset = presetOf(typed)
      if (!preset) return create(typed)
      // The one on record by the name that was typed, before the one of the preset.
      const same = (await search({ search: typed })).find((option) => option?.label.toLowerCase() === typed.trim().toLowerCase())
      return same ? same.value : ensureFluorophore(preset)
    },
    [search, create, ensureFluorophore]
  )
  return (
    <div className="grid gap-1">
      <CreateableSearchField name={name} label={label} placeholder="GFP, Cre, GCaMP6f…" search={search} create={make} />
    </div>
  )
}

export const PromoterField = ({ name }: { name: string }) => (
  <KindRefField name={name} label="Promoter" placeholder="Camk2a, CAG, hSyn…" category={KindCategory.Structure} />
)

export const NeedsField = ({ name }: { name: string }) => (
  <KindListField
    name={name}
    label="Needs"
    description="What must be there first, as it was built: Cre for a floxed one, tamoxifen for a CreER."
    category={KindCategory.Structure}
  />
)

const ConstructFields = ({ name, made, onRemove }: { name: string; made: MadeKindFragment | undefined; onRemove?: () => void }) => (
  <div className="relative grid gap-3">
    <div className="grid gap-3 sm:grid-cols-2">
      <PromoterField name={`${name}.promoter`} />
      <ProductField name={`${name}.product`} />
    </div>
    {mayBeFusion(made) && (
      <KindListField
        name={`${name}.parts`}
        label={`Is ${made!.label} a fusion protein? Its parts`}
        description="AnkG-GFP is Ankyrin-G and GFP. Leave it empty for one on its own."
        category={KindCategory.Structure}
      />
    )}
    <NeedsField name={`${name}.needs`} />
    {onRemove && (
      <Button type="button" variant="ghost" size="icon" className="absolute -right-1 -top-1 h-6 w-6" aria-label="Take this product away" onClick={onRemove}>
        <X className="h-3.5 w-3.5" />
      </Button>
    )}
  </div>
)

/** What a stretch of DNA makes, under `constructs` of the form around it, drawn as it is filled in. */
export const DnaFields = () => {
  const { control } = useFormContext<{ constructs: Construct[] }>()
  const { fields, append, remove } = useFieldArray({ control, name: 'constructs' })
  const constructs = useWatch({ control, name: 'constructs' })
  const { known, cassettes } = useConstructs(constructs)
  return (
    <div className="grid gap-4">
      {cassettes.length > 0 && <DnaCard plain cassettes={cassettes} />}
      {fields.map((field, i) => (
        <ConstructFields
          key={field.id}
          name={`constructs.${i}`}
          made={known.get(constructs[i]?.product ?? '')}
          onRemove={fields.length > 1 ? () => remove(i) : undefined}
        />
      ))}
      <Button type="button" variant="ghost" size="sm" className="h-7 justify-self-start text-xs text-muted-foreground" onClick={() => append(blankConstruct())}>
        <Plus className="mr-1 h-3 w-3" /> It makes something else too
      </Button>
    </div>
  )
}

export type NewDna = { key: string; label: string; description?: string; constructs: readonly Construct[] }

/** Make the DNA, after saying which parts a fusion protein typed new has. */
export const useMakeDna = () => {
  const [ensure] = useEnsureEntityKindMutation({
    refetchQueries: ['GetEntityKinds', 'GetEntityKind', 'KindsDna', 'DnaEncoding', 'DnaOptions', 'ChannelLabelling', 'StepsOnSample']
  })
  const [lookup] = useKindsDnaLazyQuery()
  return useCallback(
    async ({ key, label, description, constructs }: NewDna) => {
      const made = constructs.flatMap((one) => (one.product ? [{ ...one, product: one.product }] : []))
      if (made.length === 0) throw new Error('Say what is made from it: GFP, Cre, GCaMP6f.')
      if (!key) throw new Error('Give the DNA a name.')
      const fusions = made.filter(({ parts }) => parts.length > 0)
      if (fusions.length > 0) {
        const { data, error } = await lookup({ variables: { ids: fusions.map(({ product }) => product) } })
        if (error) throw error
        for (const { product, parts } of fusions) {
          const kind = data?.entityKinds.find(({ id }) => id === product)
          if (!kind) throw new Error(`No kind ${product}`)
          // Picked for another product before it was changed: not its parts.
          if (!mayBeFusion(kind)) continue
          await ensure({
            variables: {
              input: {
                key: kind.key,
                label: kind.label,
                category: kind.category,
                behaviours: parts.filter((id) => id !== product).map((id) => ({ bears: id }))
              }
            }
          })
        }
      }
      const { data } = await ensure({
        variables: { input: { key, label, description, category: KindCategory.Reagent, behaviours: made.map(encodesInputOf) } }
      })
      if (!data) throw new Error(`${label} wasn't made`)
      return data.ensureEntityKind.id
    },
    [ensure, lookup]
  )
}
