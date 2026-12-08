import { useGraphQLDialog } from '@/core/dialogs/useGraphQLDialog'
import { reportError } from '@/core/notify/reportError'
import { ChoicesField } from '@/core/forms/ChoicesField'
import { AutoDerivedStringField, StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { Button } from '@/core/ui/button'
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/core/ui/dialog'
import { Form } from '@/core/ui/form'
import { cn } from '@/core/util/utils'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import {
  type DetailEntityKindFragment,
  KindCategory,
  type KindIdentifierInput,
  KindSource,
  type UpdateEntityKindInput,
  useEnsureEntityKindMutation,
  useEntityKindOptionsQuery,
  useKindByIdentifierLazyQuery,
  useUpdateEntityKindMutation
} from '../../api/graphql'
import { readAntibody } from '../../components/entity/antibodyNames'
import { behavioursOf, fluorescencesOf } from '../../components/entity/behaviours'
import { type KindCandidate, KindLookup } from '../../components/entity/KindLookup'
import { IdentifierBadges, StructureView } from '../../components/entity/KindStructure'
import { CATEGORY_OPTIONS } from '../../components/entity/categories'
import { nm, presetOf } from '../../components/entity/fluorophores'
import { kindKeyOf } from '../../components/entity/mentionTargets'
import { useKindPicker } from '../../components/entity/pickers'
import {
  BEARS_HINT,
  BINDS_HINT,
  DyePresetSelect,
  FluorophoreField,
  HOST_HINT,
  KindListField,
  KindRefField,
  PeakFields,
  useEnsureFluorophore,
  useIgGOf
} from '../../components/entity/ReagentFields'
import {
  type DeclarationRow,
  declarationRows,
  declarationsOf,
  ParameterDeclarations
} from './ParameterDeclarations'

const ATTRIBUTES_TITLE = 'What each of its entities records (genotype, sex, date of birth)'

type ReagentType = 'antibody' | 'dye' | 'other'

const REAGENT_TYPES: { value: ReagentType; label: string; hint: string }[] = [
  { value: 'antibody', label: 'Antibody', hint: 'primary or secondary, plain or conjugated' },
  { value: 'dye', label: 'Dye or stain', hint: 'DAPI, phalloidin-AF647, a lectin' },
  { value: 'other', label: 'Other', hint: 'a fixative, a virus prep, a buffer' }
]

type CreateValues = {
  label: string
  key: string
  category: KindCategory
  description: string
  /** What it is against: a protein (primary, dye) or, for a secondary, a species. */
  targets: string | null
  host: string | null
  fluorophore: string | null
  secondary: boolean
  excitationPeak: string
  emissionPeak: string
  smiles: string
  identifiers: KindIdentifierInput[]
  attributes: DeclarationRow[]
}

/** The databases worth searching for each kind of thing. */
const LOOKUP_SOURCES: Record<ReagentType | 'kind', KindSource[]> = {
  kind: [KindSource.Uniprot, KindSource.Pubchem, KindSource.Fpbase],
  antibody: [KindSource.AntibodyRegistry],
  dye: [KindSource.Pubchem, KindSource.Fpbase],
  other: [KindSource.Pubchem]
}

const withEntry = (list: KindIdentifierInput[], c: KindCandidate) =>
  list.some((i) => i.source === c.source && i.accession === c.accession)
    ? list
    : [...list, { source: c.source, accession: c.accession }]

/** Primary (against a protein) or secondary (against another species' antibodies). */
const AntibodyRole = ({
  value,
  onChange
}: {
  value: boolean
  onChange: (secondary: boolean) => void
}) => (
  <div className="grid grid-cols-2 gap-2">
    {[
      { secondary: false, label: 'Primary', hint: 'against a protein' },
      { secondary: true, label: 'Secondary', hint: "against another species' IgG" }
    ].map((r) => (
      <button
        key={r.label}
        type="button"
        onClick={() => onChange(r.secondary)}
        className={cn(
          'rounded-md border p-2 text-left text-sm transition-colors hover:bg-muted/60',
          value === r.secondary && 'border-primary bg-primary/10 hover:bg-primary/15'
        )}
      >
        <div className="font-medium">{r.label}</div>
        <div className="text-xs text-muted-foreground">{r.hint}</div>
      </button>
    ))}
  </div>
)

const TypeChooser = ({
  value,
  onChange
}: {
  value: ReagentType
  onChange: (t: ReagentType) => void
}) => (
  <div className="grid grid-cols-3 gap-2">
    {REAGENT_TYPES.map((t) => (
      <button
        key={t.value}
        type="button"
        onClick={() => onChange(t.value)}
        className={cn(
          'rounded-md border p-2 text-left text-sm transition-colors hover:bg-muted/60',
          value === t.value && 'border-primary bg-primary/10 hover:bg-primary/15'
        )}
      >
        <div className="font-medium">{t.label}</div>
        <div className="text-xs text-muted-foreground">{t.hint}</div>
      </button>
    ))}
  </div>
)

/** "Goat anti-Chicken Alexa Fluor 488", from what is picked; the user's own label wins once typed. */
const useAntibodyLabel = (form: ReturnType<typeof useForm<CreateValues>>, active: boolean) => {
  const [host, targets, fluorophore] = useWatch({
    control: form.control,
    name: ['host', 'targets', 'fluorophore']
  })
  const ids = [host, targets, fluorophore].filter((id): id is string => !!id)
  const { data } = useEntityKindOptionsQuery({
    variables: { values: ids },
    skip: !active || ids.length === 0
  })
  const labelOf = (id: string | null) =>
    id ? data?.options.find((o) => o.value === id)?.label : undefined
  const suggestion =
    active && labelOf(targets)
      ? [labelOf(host), `anti-${labelOf(targets)}`, labelOf(fluorophore)].filter(Boolean).join(' ')
      : undefined
  const typed = !!form.formState.dirtyFields.label
  useEffect(() => {
    if (suggestion && !typed) form.setValue('label', suggestion, { shouldDirty: false })
  }, [suggestion, typed, form])
}

const blank = (value: string | null | undefined) => (value ? value : undefined)
const listOf = (...ids: (string | null | undefined)[]) => ids.filter((id): id is string => !!id)

/** A new kind; as a reagent, also what it binds and bears (its IgG, its dye), so channels can say what they show. */
export const CreateEntityKindForm = ({ category }: { category?: KindCategory }) => {
  const [ensure] = useEnsureEntityKindMutation({
    refetchQueries: ['GetEntityKinds', 'ChannelLabelling']
  })
  const submit = useGraphQLDialog(ensure, { errorTitle: "Couldn't make the kind" })
  const ensureKind = useKindPicker().create
  const iggOf = useIgGOf()
  const ensureFluorophore = useEnsureFluorophore()
  const [findExisting] = useKindByIdentifierLazyQuery()
  const [existing, setExisting] = useState<{ id: string; label: string }>()
  const form = useForm<CreateValues>({
    defaultValues: {
      label: '',
      key: '',
      category: category ?? KindCategory.Other,
      description: '',
      targets: null,
      host: null,
      fluorophore: null,
      secondary: false,
      excitationPeak: '',
      emissionPeak: '',
      smiles: '',
      identifiers: [],
      attributes: []
    }
  })
  const secondary = useWatch({ control: form.control, name: 'secondary' })
  const [smiles, identifiers, emissionPeak] = useWatch({
    control: form.control,
    name: ['smiles', 'identifiers', 'emissionPeak']
  })
  const [type, setType] = useState<ReagentType>('antibody')
  const reagent = useWatch({ control: form.control, name: 'category' }) === KindCategory.Reagent
  useAntibodyLabel(form, reagent && type === 'antibody')

  const antibodyFacts = async (v: CreateValues) => {
    // An antibody bears its species' IgG; a secondary binds the IgG of the species it is against.
    try {
      return {
        bears: listOf(v.host && (await iggOf(v.host)), v.fluorophore),
        binds: listOf(v.targets && (v.secondary ? await iggOf(v.targets) : v.targets))
      }
    } catch (error) {
      reportError(error, "Couldn't make the species' IgG")
      return null
    }
  }

  /** An entry picked from a database fills what it knows; what the user typed stays. */
  const pick = async (c: KindCandidate) => {
    const v = form.getValues()
    form.setValue('identifiers', withEntry(v.identifiers, c), { shouldDirty: true })
    if (!form.formState.dirtyFields.label || !v.label)
      form.setValue('label', c.label, { shouldDirty: true })
    if (!v.description && c.description) form.setValue('description', c.description)
    if (c.smiles) form.setValue('smiles', c.smiles)
    if (c.emissionPeak) {
      form.setValue('excitationPeak', c.excitationPeak ?? '')
      form.setValue('emissionPeak', c.emissionPeak)
    }
    try {
      if (reagent && type === 'antibody') {
        // From its name: the registry's target for a secondary is "IgG(H+L)" and the like.
        const read = readAntibody(c)
        if (read.host && !v.host) form.setValue('host', String(await ensureKind(read.host)))
        if (read.secondary) form.setValue('secondary', true)
        // A primary's target only while the user hasn't said it is a secondary.
        if (read.against && !v.targets && (read.secondary || !v.secondary))
          form.setValue('targets', String(await ensureKind(read.against)))
        const conjugate = c.conjugate ? presetOf(c.conjugate) : undefined
        if (conjugate && !v.fluorophore) form.setValue('fluorophore', await ensureFluorophore(conjugate))
      }
      const { data } = await findExisting({
        variables: { identifier: { source: c.source, accession: c.accession } }
      })
      setExisting(data?.entityKinds[0])
    } catch (error) {
      reportError(error, `Couldn't fill in from ${c.label}`)
    }
  }

  const onSubmit = async (v: CreateValues) => {
    const antibody = reagent && type === 'antibody' ? await antibodyFacts(v) : {}
    if (!antibody) return
    const bonds =
      !reagent || type === 'other'
        ? {}
        : type === 'antibody'
          ? antibody
          : { binds: listOf(v.targets), bears: listOf(v.fluorophore) }
    // Peaks in every mode: a fluorescent protein picked from FPbase as a plain kind glows too.
    const behaviours = behavioursOf({
      ...bonds,
      excitation: blank(v.excitationPeak),
      emission: blank(v.emissionPeak)
    })
    return submit({
      variables: {
        input: {
          key: v.key,
          label: v.label,
          category: v.category,
          description: blank(v.description),
          smiles: blank(v.smiles?.trim()),
          identifiers: v.identifiers.length ? v.identifiers : undefined,
          attributes: v.attributes.length ? declarationsOf(v.attributes) : undefined,
          behaviours: behaviours.length ? behaviours : undefined
        }
      }
    })
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <DialogHeader>
          <DialogTitle>{reagent ? 'New reagent' : 'New entity kind'}</DialogTitle>
          <DialogDescription>
            {reagent
              ? 'What it binds and how it glows: stains record which reagents touched a sample, and each channel derives what it shows from these.'
              : 'A kind of thing: Animal, Slice, Cell, MAP2. A kind that exists is returned as it is.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <ChoicesField name="category" label="Category" options={CATEGORY_OPTIONS} />
          {reagent && <TypeChooser value={type} onChange={setType} />}
          <KindLookup sources={LOOKUP_SOURCES[reagent ? type : 'kind']} onPick={pick} />
          {identifiers.length > 0 && (
            <IdentifierBadges
              identifiers={identifiers}
              onRemove={(i) =>
                form.setValue(
                  'identifiers',
                  identifiers.filter((x) => x.source !== i.source || x.accession !== i.accession)
                )
              }
            />
          )}
          {existing && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {existing.label} already names this entry: creating makes a second kind for it.
            </p>
          )}
          {reagent && type === 'antibody' && (
            <div className="grid gap-3 rounded-md border p-3">
              <AntibodyRole
                value={secondary}
                onChange={(s) => form.setValue('secondary', s)}
              />
              <KindRefField name="host" label="Raised in" description={HOST_HINT} />
              <KindRefField
                name="targets"
                label="Against"
                description={
                  secondary
                    ? 'The species whose antibodies it binds (Chicken): it binds Chicken IgG.'
                    : 'The protein it binds (MAP2).'
                }
              />
              <FluorophoreField description="Conjugated fluorophore, if any: a secondary usually bears one, a plain primary none." />
            </div>
          )}
          {reagent && type === 'dye' && (
            <div className="grid gap-3 rounded-md border p-3">
              <DyePresetSelect
                onPick={async (preset) => {
                  form.setValue('label', preset.label, { shouldDirty: true })
                  form.setValue('excitationPeak', nm(preset.excitation))
                  form.setValue('emissionPeak', nm(preset.emission))
                  if (preset.binds && !form.getValues('targets'))
                    form.setValue('targets', await ensureKind(preset.binds))
                }}
              />
              <KindRefField
                name="targets"
                label="Binds"
                description="DNA for DAPI, F-actin for phalloidin."
              />
              <PeakFields description="Its own peaks, if it glows itself (DAPI)." />
              <FluorophoreField description="Or the fluorophore it bears (phalloidin-AF647)." />
            </div>
          )}
          <StringField
            name="label"
            label="Label"
            placeholder={reagent ? 'Goat anti-Chicken Alexa Fluor 488' : 'Pyramidal cell'}
          />
          <AutoDerivedStringField
            name="key"
            sourceName="label"
            deriveValue={kindKeyOf}
            label="Key"
            description="One word, what apps ask for."
          />
          <StringField
            name="description"
            label="Description"
            description={reagent ? 'Vendor, catalogue number, dilution.' : undefined}
          />
          {!(reagent && type === 'antibody') && (
            <StringField
              name="smiles"
              label="Structure (SMILES)"
              description="For a small molecule; picked from PubChem it fills itself."
            />
          )}
          {smiles?.trim() && <StructureView smiles={smiles.trim()} />}
          {!(reagent && type === 'dye') && emissionPeak && (
            <PeakFields description="From the database: makes it a fluorophore a channel can detect." />
          )}
          <ParameterDeclarations
            name="attributes"
            title={ATTRIBUTES_TITLE}
            add="Attribute"
            placeholder="genotype"
          />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Create</Button>
        </DialogFooter>
      </form>
    </Form>
  )
}

type EditValues = {
  label: string
  description: string
  category: KindCategory
  binds: string[]
  bears: string[]
  excitationPeak: string
  emissionPeak: string
  smiles: string
  identifiers: KindIdentifierInput[]
  attributes: DeclarationRow[]
}

const valuesOf = (kind: DetailEntityKindFragment): EditValues => ({
  label: kind.label,
  description: kind.description ?? '',
  category: kind.category,
  binds: kind.binds.map((k) => k.id),
  bears: kind.bears.map((k) => k.id),
  excitationPeak: fluorescencesOf(kind)[0]?.excitation ?? '',
  emissionPeak: fluorescencesOf(kind)[0]?.emission ?? '',
  smiles: kind.smiles ?? '',
  identifiers: kind.identifiers.map(({ source, accession }) => ({ source, accession })),
  attributes: declarationRows(kind.attributes)
})

const BEHAVIOUR_FIELDS = ['binds', 'bears', 'excitationPeak', 'emissionPeak'] as const

/** Only what changed: an untouched field is left as the server has it; an emptied one is cleared. */
const changes = (
  kind: DetailEntityKindFragment,
  before: EditValues,
  after: EditValues
): Partial<UpdateEntityKindInput> => {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(after) as (keyof EditValues)[]) {
    const [a, b] = [after[key], before[key]]
    if (JSON.stringify(a) === JSON.stringify(b)) continue
    if (key === 'attributes') out[key] = declarationsOf(after.attributes)
    else if ((BEHAVIOUR_FIELDS as readonly string[]).includes(key)) continue
    else out[key] = a === '' && key !== 'description' ? null : a
  }
  if (BEHAVIOUR_FIELDS.some((key) => JSON.stringify(after[key]) !== JSON.stringify(before[key]))) {
    // The form edits one fluorescence; any further ones (a tandem dye's) are kept as they are.
    const others = fluorescencesOf(kind)
      .slice(1)
      .map((b) => ({ fluoresces: { excitation: b.excitation ?? undefined, emission: b.emission ?? '' } }))
    out.behaviours = [
      ...behavioursOf({
        binds: after.binds,
        bears: after.bears,
        excitation: after.excitationPeak,
        emission: after.emissionPeak
      }),
      ...others
    ]
  }
  return out
}

/** Relabel, redescribe or recategorize a kind, and say what it does as a reagent or dye; its key stays. */
export const EditEntityKindForm = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [update] = useUpdateEntityKindMutation({
    refetchQueries: ['GetEntityKind', 'GetEntityKinds', 'ChannelLabelling']
  })
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't change the kind" })
  const before = valuesOf(kind)
  const form = useForm<EditValues>({ defaultValues: before })
  const [smiles, identifiers] = useWatch({ control: form.control, name: ['smiles', 'identifiers'] })
  const link = (c: KindCandidate) => {
    const v = form.getValues()
    form.setValue('identifiers', withEntry(v.identifiers, c), { shouldDirty: true })
    if (c.smiles && !v.smiles) form.setValue('smiles', c.smiles)
    if (c.emissionPeak && !v.emissionPeak) {
      form.setValue('excitationPeak', c.excitationPeak ?? '')
      form.setValue('emissionPeak', c.emissionPeak)
    }
  }
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) =>
          submit({ variables: { input: { id: kind.id, ...changes(kind, before, values) } } })
        )}
      >
        <DialogHeader>
          <DialogTitle>Edit {kind.label}</DialogTitle>
          <DialogDescription>
            Its key, <span className="font-mono">{kind.key}</span>, stays: apps ask for it by that.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <StringField name="label" label="Label" />
          <ChoicesField name="category" label="Category" options={CATEGORY_OPTIONS} />
          <StringField name="description" label="Description" />
          <div className="grid gap-3 rounded-md border p-3">
            <p className="text-xs text-muted-foreground">
              As a reagent or dye: what it binds and what it bears. A channel follows these from its
              fluorophore to what it shows.
            </p>
            <KindListField name="binds" label="Binds" description={BINDS_HINT} />
            <KindListField name="bears" label="Bears" description={BEARS_HINT} />
            <PeakFields description="Makes it a fluorophore a channel can detect." />
          </div>
          <div className="grid gap-3 rounded-md border p-3">
            <p className="text-xs text-muted-foreground">
              Its entries in public databases, and its structure if it is a small molecule.
            </p>
            {identifiers.length > 0 && (
              <IdentifierBadges
                identifiers={identifiers}
                onRemove={(i) =>
                  form.setValue(
                    'identifiers',
                    identifiers.filter((x) => x.source !== i.source || x.accession !== i.accession),
                    { shouldDirty: true }
                  )
                }
              />
            )}
            <KindLookup
              sources={[
                KindSource.Pubchem,
                KindSource.Uniprot,
                KindSource.Fpbase,
                KindSource.AntibodyRegistry
              ]}
              onPick={link}
            />
            <StringField name="smiles" label="Structure (SMILES)" />
            {smiles?.trim() && <StructureView smiles={smiles.trim()} />}
          </div>
          <ParameterDeclarations
            name="attributes"
            title={ATTRIBUTES_TITLE}
            add="Attribute"
            placeholder="genotype"
          />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
