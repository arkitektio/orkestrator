import { useGraphQLDialog } from '@/core/dialogs/useGraphQLDialog'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { Button } from '@/core/ui/button'
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle
} from '@/core/ui/dialog'
import { Form } from '@/core/ui/form'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import {
  type DetailEntityKindFragment,
  type KindCandidateFragment,
  KindCategory,
  type KindIdentifierInput,
  KindSource,
  type UpdateEntityKindInput,
  useEnsureEntityKindMutation,
  useUpdateEntityKindMutation
} from '../../api/graphql'
import { behavioursOf, fluorescencesOf, keptInputsOf } from '../../components/entity/behaviours'
import { CATEGORY_HINT, CATEGORY_LABEL } from '../../components/entity/categories'
import { DatabaseSearch } from '../../components/entity/DatabaseSearch'
import { LinkedEntries, NameFields, blank } from '../../components/entity/KindFormParts'
import { BEARS_HINT, BINDS_HINT, KindListField, PeakFields } from '../../components/entity/ReagentFields'
import { IconChoices } from '../../components/entity/reagentIcons'
import { CATEGORY_ICON } from '../../components/knowledge/icons'
import { type DeclarationRow, declarationRows, declarationsOf, ParameterDeclarations } from './ParameterDeclarations'

const ATTRIBUTES_TITLE = 'What each one of them records (genotype, sex, date of birth)'

const CATEGORY_CHOICES = Object.values(KindCategory).map((value) => ({
  value,
  label: CATEGORY_LABEL[value],
  hint: CATEGORY_HINT[value],
  icon: CATEGORY_ICON[value]
}))

/** What a new kind can be here. A reagent has a dialog of its own (`createreagent`). */
const NEW_KIND_CHOICES = CATEGORY_CHOICES.filter((choice) => choice.value !== KindCategory.Reagent)

type CreateValues = { label: string; key: string; category: KindCategory; description: string; attributes: DeclarationRow[] }

/**
 * A new kind of thing: what sort it is, by its picture, and its name. Nothing
 * else: a reagent, with what it binds and how it fluoresces, is made in its own
 * dialog.
 */
export const CreateEntityKindForm = ({ category }: { category?: KindCategory }) => {
  const [ensure] = useEnsureEntityKindMutation({ refetchQueries: ['GetEntityKinds'] })
  const submit = useGraphQLDialog(ensure, { errorTitle: "Couldn't make the kind" })
  const form = useForm<CreateValues>({
    defaultValues: {
      label: '',
      key: '',
      category: category && category !== KindCategory.Reagent ? category : KindCategory.Subject,
      description: '',
      attributes: []
    }
  })
  const picked = useWatch({ control: form.control, name: 'category' })
  return (
    <Form {...form}>
      <DialogForm
        onSubmit={form.handleSubmit((v) =>
          submit({
            variables: {
              input: {
                key: v.key,
                label: v.label,
                category: v.category,
                description: blank(v.description),
                attributes: v.attributes.length ? declarationsOf(v.attributes) : undefined
              }
            }
          })
        )}
      >
        <DialogHeader>
          <DialogTitle>New kind</DialogTitle>
          <DialogDescription>
            A kind of thing: Animal, Slice, Cell, Hippocampus. A kind that exists already is kept as it is.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices
            label="What sort of thing"
            options={NEW_KIND_CHOICES}
            value={picked}
            onChange={(next) => form.setValue('category', next)}
          />
          <NameFields placeholder="Pyramidal cell" />
          <StringField name="description" label="Notes" />
          <ParameterDeclarations name="attributes" title={ATTRIBUTES_TITLE} placeholder="genotype" columns />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Create</Button>
        </DialogFooter>
      </DialogForm>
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
    if (JSON.stringify(after[key]) === JSON.stringify(before[key])) continue
    if (key === 'attributes') out[key] = declarationsOf(after.attributes)
    else if ((BEHAVIOUR_FIELDS as readonly string[]).includes(key)) continue
    else out[key] = after[key] === '' && key !== 'description' ? null : after[key]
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
      ...others,
      // What its entities record (an expiry, kinds of their own) stays: the list is replaced.
      ...keptInputsOf(kind)
    ]
  }
  return out
}

const entryKey = (entry: KindIdentifierInput) => `${entry.source}:${entry.accession}`

/** Rename a kind, move it to another category, and say what it does as a reagent and where it is listed; its key stays. */
export const EditEntityKindForm = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [update] = useUpdateEntityKindMutation({
    refetchQueries: ['GetEntityKind', 'GetEntityKinds', 'ChannelLabelling']
  })
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't change the kind" })
  const before = valuesOf(kind)
  const form = useForm<EditValues>({ defaultValues: before })
  const listed = kind.identifiers.map(({ source, accession }) => ({ source, accession }))
  const [identifiers, setIdentifiers] = useState<KindIdentifierInput[]>(listed)
  const [source, setSource] = useState<KindSource>(listed[0]?.source ?? KindSource.Uniprot)
  const [searchRound, setSearchRound] = useState(0)
  const category = useWatch({ control: form.control, name: 'category' })
  // Bonds and peaks are asked of a reagent, and of any kind that already has some.
  const acts =
    category === KindCategory.Reagent ||
    kind.binds.length > 0 ||
    kind.bears.length > 0 ||
    kind.fluoresces ||
    !!kind.smiles

  /** Link an entry, and take the peaks and structure it brings where none is set. */
  const link = (candidate: KindCandidateFragment) => {
    const entry = { source: candidate.source, accession: candidate.accession }
    setIdentifiers((all) => (all.some((other) => entryKey(other) === entryKey(entry)) ? all : [...all, entry]))
    setSearchRound((round) => round + 1)
    const fill = (name: 'excitationPeak' | 'emissionPeak' | 'smiles', value?: string | null) => {
      if (value && !form.getValues(name)) form.setValue(name, value, { shouldDirty: true })
    }
    fill('excitationPeak', candidate.excitationPeak)
    fill('emissionPeak', candidate.emissionPeak)
    fill('smiles', candidate.smiles)
  }

  const relinked = identifiers.map(entryKey).join() !== listed.map(entryKey).join()

  return (
    <Form {...form}>
      <DialogForm
        onSubmit={form.handleSubmit((values) =>
          submit({
            variables: {
              input: {
                id: kind.id,
                ...changes(kind, before, values),
                ...(relinked ? { identifiers } : {})
              }
            }
          })
        )}
      >
        <DialogHeader>
          <DialogTitle>Edit {kind.label}</DialogTitle>
          <DialogDescription>
            Its key, <span className="font-mono">{kind.key}</span>, stays: apps ask for it by that.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices
            compact
            label="Category"
            options={CATEGORY_CHOICES}
            value={category}
            onChange={(next) => form.setValue('category', next, { shouldDirty: true })}
          />
          <StringField name="label" label="Name" />
          <StringField name="description" label="Notes" />
          {acts && (
            <>
              <KindListField name="binds" label="Binds" description={BINDS_HINT} />
              <KindListField name="bears" label="Carries" description={BEARS_HINT} />
              <PeakFields description="Set, a channel can detect it." />
              <StringField name="smiles" label="Structure" placeholder="SMILES" />
            </>
          )}
          <div className="grid gap-2">
            <div className="text-sm font-medium">Listed in</div>
            <LinkedEntries
              entries={identifiers}
              onRemove={(entry) => setIdentifiers((all) => all.filter((other) => other !== entry))}
            />
            <DatabaseSearch key={searchRound} source={source} onSourceChange={setSource} onPick={link} />
          </div>
          <ParameterDeclarations name="attributes" title={ATTRIBUTES_TITLE} placeholder="genotype" columns />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}
