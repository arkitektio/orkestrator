import { behavioursOf } from '../../components/entity/behaviours'
import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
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
  KindCategory,
  useEnsureEntityKindMutation,
  useEntityKindOptionsQuery
} from '../../api/graphql'
import { dnaName } from '../../components/entity/dna/dna'
import { blankConstruct, type Construct, DnaFields, useConstructs, useMakeDna } from '../../components/entity/dna/DnaFields'
import { NameFields, blank, listOf } from '../../components/entity/KindFormParts'
import {
  FluorophoreField,
  KindRefField,
  PeakFields,
  useIgGOf
} from '../../components/entity/ReagentFields'
import { IconChoices, REAGENT_ICON } from '../../components/entity/reagentIcons'
import { REAGENT_TYPES, type ReagentType } from '../../components/entity/reagentTypes'

const TYPE_CHOICES = REAGENT_TYPES.map((type) => ({ ...type, icon: REAGENT_ICON[type.value] }))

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
  /** What is made from it, where it is DNA. */
  constructs: Construct[]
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

/** "Camk2a-Cre", from what it makes; a name typed wins. */
const useDnaLabel = (form: ReturnType<typeof useForm<ReagentValues>>, active: boolean) => {
  const suggestion = dnaName(useConstructs(useWatch({ control: form.control, name: 'constructs' })).cassettes)
  const typed = !!form.formState.dirtyFields.label
  useEffect(() => {
    if (active && suggestion && !typed) form.setValue('label', suggestion, { shouldDirty: false })
  }, [active, suggestion, typed, form])
}

/**
 * A new reagent, asked for the way it is spoken of at the bench: what it is,
 * then what it was raised in, what it is against and what it carries. Those become its bonds, so channels
 * can say what they show. `type` opens it on one of them.
 */
export const CreateReagentForm = ({ type: initial = 'primary' }: { type?: ReagentType }) => {
  const [ensure] = useEnsureEntityKindMutation({
    refetchQueries: ['GetEntityKinds', 'ChannelLabelling']
  })
  const submit = useGraphQLDialog(ensure, { errorTitle: "Couldn't make the reagent" })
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
      smiles: '',
      constructs: [blankConstruct()]
    }
  })
  const [type, setType] = useState<ReagentType>(initial)
  const antibody = type === 'primary' || type === 'secondary'
  const secondary = type === 'secondary'
  useAntibodyLabel(form, antibody)
  useDnaLabel(form, type === 'dna')
  const makeDna = useMakeDna()
  const { submit: submitDna } = useDialogSubmit(makeDna, { errorTitle: "Couldn't make the DNA" })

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
    if (type === 'dna')
      return submitDna({ key: v.key, label: v.label, description: blank(v.description), constructs: v.constructs })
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
            Say what it is, what it binds and what it carries. Each channel then reads what it
            shows from the reagents a sample was stained with.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices label="What it is" options={TYPE_CHOICES} value={type} onChange={setType} />

          {antibody && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <KindRefField name="host" label="Raised in" placeholder="A species" category={KindCategory.Specimen} />
                {secondary ? (
                  <KindRefField name="targets" label="Against" placeholder="A species" category={KindCategory.Specimen} />
                ) : (
                  <KindRefField name="targets" label="Against" placeholder="A protein" category={KindCategory.Structure} />
                )}
              </div>
              <FluorophoreField />
            </>
          )}
          {type === 'dye' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <KindRefField name="targets" label="Stains" placeholder="DNA, F-actin…" category={KindCategory.Structure} />
                <FluorophoreField description="If it fluoresces through a dye it carries." />
              </div>
              <PeakFields description="If it fluoresces itself." />
            </>
          )}
          {type === 'protein' && <PeakFields />}
          {type === 'dna' && <DnaFields />}
          {type === 'molecule' && (
            <>
              <KindRefField name="targets" label="Acts on" placeholder="Nothing in particular" category={KindCategory.Structure} />
              <StringField name="smiles" label="Structure" placeholder="SMILES" />
            </>
          )}

          <NameFields placeholder={type === 'dna' ? 'Camk2a-Cre' : 'Goat anti-Chicken Alexa Fluor 488'} />
          <StringField name="description" label="Notes" placeholder="Vendor, catalogue number, dilution" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Create</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}
