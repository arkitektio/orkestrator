import { readAntibody } from '../../components/entity/antibodyNames'
import { behavioursOf } from '../../components/entity/behaviours'
import { useGraphQLDialog } from '@/core/dialogs/useGraphQLDialog'
import { reportError } from '@/core/notify/reportError'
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
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import {
  type KindCandidateFragment,
  KindCategory,
  type KindIdentifierInput,
  KindSource,
  useEnsureEntityKindMutation,
  useEntityKindOptionsQuery
} from '../../api/graphql'
import { DatabaseSearch } from '../../components/entity/DatabaseSearch'
import { presetOf } from '../../components/entity/fluorophores'
import { LinkedEntries, NameFields, blank, listOf } from '../../components/entity/KindFormParts'
import { useKindPicker } from '../../components/entity/pickers'
import {
  FluorophoreField,
  KindRefField,
  PeakFields,
  useEnsureFluorophore,
  useIgGOf
} from '../../components/entity/ReagentFields'
import { IconChoices, REAGENT_ICON } from '../../components/entity/reagentIcons'
import {
  REAGENT_TYPES,
  type ReagentType,
  conjugateOf
} from '../../components/entity/reagentTypes'

const TYPE_CHOICES = REAGENT_TYPES.map((type) => ({ ...type, icon: REAGENT_ICON[type.value] }))

/** The database a reagent of each type is most likely listed in. */
const databaseOf = (type: ReagentType): KindSource =>
  REAGENT_TYPES.find((entry) => entry.value === type)?.database ?? KindSource.Pubchem

/** What the answers amount to: what it binds and bears, how it fluoresces, its structure. */
type ReagentFacts = { binds?: string[]; bears?: string[]; excitation?: string; emission?: string; smiles?: string }

type ReagentValues = {
  label: string
  key: string
  description: string
  /** What it is against: a protein (primary, dye) or, for a secondary, a species. */
  targets: string | null
  host: string | null
  fluorophore: string | null
  excitationPeak: string
  emissionPeak: string
  smiles: string
}

/** "Goat anti-Chicken Alexa Fluor 488", from what is picked; the user's own name wins once typed. */
const useAntibodyLabel = (form: ReturnType<typeof useForm<ReagentValues>>, active: boolean) => {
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

/**
 * A new reagent, asked for the way it is spoken of at the bench: what it is,
 * then where it is listed (which fills the rest), then what it was raised in,
 * what it is against and what it carries. Those become its bonds, so channels
 * can say what they show. `type` opens it on one of the six.
 */
export const CreateReagentForm = ({ type: initial = 'primary' }: { type?: ReagentType }) => {
  const [ensure] = useEnsureEntityKindMutation({
    refetchQueries: ['GetEntityKinds', 'ChannelLabelling']
  })
  const submit = useGraphQLDialog(ensure, { errorTitle: "Couldn't make the reagent" })
  const ensureKind = useKindPicker().create
  const ensureFluorophore = useEnsureFluorophore()
  const iggOf = useIgGOf()
  const form = useForm<ReagentValues>({
    defaultValues: {
      label: '',
      key: '',
      description: '',
      targets: null,
      host: null,
      fluorophore: null,
      excitationPeak: '',
      emissionPeak: '',
      smiles: ''
    }
  })
  const [type, setType] = useState<ReagentType>(initial)
  const [identifiers, setIdentifiers] = useState<KindIdentifierInput[]>([])
  const [source, setSource] = useState<KindSource>(() => databaseOf(initial))
  // Remounts the search box, emptied, once an entry was taken from it.
  const [searchRound, setSearchRound] = useState(0)
  const antibody = type === 'primary' || type === 'secondary'
  const secondary = type === 'secondary'
  useAntibodyLabel(form, antibody)

  const chooseType = (next: ReagentType) => {
    setType(next)
    setSource(databaseOf(next))
  }

  /** Take an entry: its name, its accession and whatever else it says. Each fact fills only what it can. */
  const adopt = async (candidate: KindCandidateFragment) => {
    form.setValue('label', candidate.label, { shouldDirty: true })
    setIdentifiers([{ source: candidate.source, accession: candidate.accession }])
    setSearchRound((round) => round + 1)
    if (candidate.excitationPeak) form.setValue('excitationPeak', candidate.excitationPeak)
    if (candidate.emissionPeak) form.setValue('emissionPeak', candidate.emissionPeak)
    if (candidate.smiles) form.setValue('smiles', candidate.smiles)
    if (candidate.description && !form.getValues('description'))
      form.setValue('description', candidate.description)

    if (candidate.source === KindSource.AntibodyRegistry) {
      // From its name too: the registry's own target for a secondary is "IgG(H+L)" and the like.
      const read = readAntibody(candidate)
      setType(read.secondary ? 'secondary' : 'primary')
      try {
        if (read.host) form.setValue('host', await ensureKind(read.host))
        if (read.against) form.setValue('targets', await ensureKind(read.against))
        // Only a dye whose peaks are known: an unknown one is found in FPbase, under the field.
        const preset = presetOf(conjugateOf(candidate) ?? '')
        if (preset) form.setValue('fluorophore', await ensureFluorophore(preset))
      } catch (error) {
        reportError(error, `Couldn't take everything ${candidate.label} says`)
      }
    } else if (candidate.source === KindSource.Fpbase) {
      if (type !== 'dye' && type !== 'protein') setType('dye')
    } else if (candidate.source === KindSource.Pubchem) {
      if (type !== 'dye') setType('molecule')
    }
  }

  /** The bonds and peaks the answers amount to, by type. Null when a species' IgG could not be made. */
  const factsOf = async (v: ReagentValues): Promise<ReagentFacts | null> => {
    if (type === 'other') return {}
    if (type === 'protein') return { excitation: blank(v.excitationPeak), emission: blank(v.emissionPeak) }
    if (type === 'molecule') return { binds: listOf(v.targets), smiles: blank(v.smiles) }
    if (type === 'dye')
      return {
        binds: listOf(v.targets),
        bears: listOf(v.fluorophore),
        excitation: blank(v.excitationPeak),
        emission: blank(v.emissionPeak),
        smiles: blank(v.smiles)
      }
    // An antibody bears its species' IgG; a secondary binds the IgG of the species it is against.
    try {
      return {
        bears: listOf(v.host && (await iggOf(v.host)), v.fluorophore),
        binds: listOf(v.targets && (secondary ? await iggOf(v.targets) : v.targets))
      }
    } catch (error) {
      reportError(error, "Couldn't make the species' IgG")
      return null
    }
  }

  const onSubmit = async (v: ReagentValues) => {
    const facts = await factsOf(v)
    if (!facts) return
    const behaviours = behavioursOf(facts)
    return submit({
      variables: {
        input: {
          key: v.key,
          label: v.label,
          category: KindCategory.Reagent,
          description: blank(v.description),
          identifiers: identifiers.length ? identifiers : undefined,
          smiles: facts.smiles,
          behaviours: behaviours.length ? behaviours : undefined
        }
      }
    })
  }

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit(onSubmit)}>
        <DialogHeader>
          <DialogTitle>New reagent</DialogTitle>
          <DialogDescription>
            Say what it is and find it where it is listed: the rest fills in. Each channel then
            reads what it shows from the reagents a sample was stained with.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices label="What it is" options={TYPE_CHOICES} value={type} onChange={chooseType} />

          <div className="grid gap-2">
            <DatabaseSearch key={searchRound} source={source} onSourceChange={setSource} onPick={adopt} />
            <LinkedEntries
              entries={identifiers}
              onRemove={(entry) => setIdentifiers((all) => all.filter((other) => other !== entry))}
            />
          </div>

          {antibody && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <KindRefField name="host" label="Raised in" placeholder="A species" />
                {secondary ? (
                  <KindRefField name="targets" label="Against" placeholder="A species" />
                ) : (
                  <KindRefField name="targets" label="Against" placeholder="A protein" database={KindSource.Uniprot} />
                )}
              </div>
              <FluorophoreField />
            </>
          )}
          {type === 'dye' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <KindRefField name="targets" label="Stains" placeholder="DNA, F-actin…" />
                <FluorophoreField description="If it fluoresces through a dye it carries." />
              </div>
              <PeakFields description="If it fluoresces itself." />
            </>
          )}
          {type === 'protein' && <PeakFields />}
          {type === 'molecule' && (
            <>
              <KindRefField name="targets" label="Acts on" placeholder="Nothing in particular" database={KindSource.Uniprot} />
              <StringField name="smiles" label="Structure" placeholder="SMILES" />
            </>
          )}

          <NameFields placeholder="Goat anti-Chicken Alexa Fluor 488" />
          <StringField name="description" label="Notes" placeholder="Vendor, catalogue number, dilution" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Create</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}
