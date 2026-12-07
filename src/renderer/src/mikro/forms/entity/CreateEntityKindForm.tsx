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
  type UpdateEntityKindInput,
  useEnsureEntityKindMutation,
  useEntityKindOptionsQuery,
  useUpdateEntityKindMutation
} from '../../api/graphql'
import { CATEGORY_OPTIONS } from '../../components/entity/categories'
import { nm } from '../../components/entity/fluorophores'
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
  useIgGOf
} from '../../components/entity/ReagentFields'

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
}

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
      emissionPeak: ''
    }
  })
  const secondary = useWatch({ control: form.control, name: 'secondary' })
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

  const onSubmit = async (v: CreateValues) => {
    const antibody = reagent && type === 'antibody' ? await antibodyFacts(v) : {}
    if (!antibody) return
    const facts =
      !reagent || type === 'other'
        ? {}
        : type === 'antibody'
          ? antibody
          : {
              binds: listOf(v.targets),
              bears: listOf(v.fluorophore),
              excitationPeak: blank(v.excitationPeak),
              emissionPeak: blank(v.emissionPeak)
            }
    return submit({
      variables: {
        input: {
          key: v.key,
          label: v.label,
          category: v.category,
          description: blank(v.description),
          ...facts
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
}

const valuesOf = (kind: DetailEntityKindFragment): EditValues => ({
  label: kind.label,
  description: kind.description ?? '',
  category: kind.category,
  binds: kind.binds.map((k) => k.id),
  bears: kind.bears.map((k) => k.id),
  excitationPeak: kind.excitationPeak ?? '',
  emissionPeak: kind.emissionPeak ?? ''
})

/** Only what changed: an untouched field is left as the server has it; an emptied one is cleared. */
const changes = (before: EditValues, after: EditValues): Partial<UpdateEntityKindInput> => {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(after) as (keyof EditValues)[]) {
    const [a, b] = [after[key], before[key]]
    if (Array.isArray(a) && Array.isArray(b) ? a.join() === b.join() : a === b) continue
    out[key] = a === '' && key !== 'description' ? null : a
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
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) =>
          submit({ variables: { input: { id: kind.id, ...changes(before, values) } } })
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
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
