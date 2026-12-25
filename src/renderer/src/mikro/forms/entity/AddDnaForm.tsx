import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
import { Button } from '@/core/ui/button'
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from '@/core/ui/dialog'
import { Form } from '@/core/ui/form'
import { Switch } from '@/core/ui/switch'
import { SearchField } from '@arkitektio/bsx/ports/forms/SearchField'
import { Library, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import {
  type DetailEntityKindFragment,
  useDnaOptionsLazyQuery,
  useKindsDnaQuery,
  useUpdateEntityKindMutation,
  useUpdateEntityMutation
} from '../../api/graphql'
import { behaviourInputsOf } from '../../components/entity/behaviours'
import { DnaCard } from '../../components/entity/dna/CassetteView'
import { type Dna, dnaIn, dnaName, madeBy } from '../../components/entity/dna/dna'
import { blankConstruct, type Construct, DnaFields, useConstructs, useMakeDna } from '../../components/entity/dna/DnaFields'
import { NameFields } from '../../components/entity/KindFormParts'
import { IconChoices } from '../../components/entity/reagentIcons'

/** What the DNA is put in: one animal, whose own column names what it carries, or every one of a kind. */
export type DnaHost =
  | { entity: { id: string; name: string; column: string; carries: readonly string[] } }
  | { kind: DetailEntityKindFragment }

type Values = { dna: string | null; label: string; key: string; constructs: Construct[] }

const WAYS = [
  { value: 'known' as const, label: 'One on record', icon: Library },
  { value: 'new' as const, label: 'New', icon: Plus }
]

const REFETCH = ['GetEntity', 'GetEntityKind', 'GetKindEntities', 'KindsDna', 'DnaCarriedBy', 'ChannelLabelling', 'StepsOnSample']

/** What it carries once the DNA is in it: "carries GFP" goes when the DNA makes that GFP, since it says the same, less well. */
export const carriesWith = (before: readonly string[], dna: string, instead: ReadonlySet<string>): string[] => [
  ...before.filter((id) => id !== dna && !instead.has(id)),
  dna
]

/** Say which DNA something has in it: one on record, or one described now (its promoter, what it makes, what it needs). */
export const AddDnaForm = (host: DnaHost) => {
  const [way, setWay] = useState<'known' | 'new'>('new')
  const [replace, setReplace] = useState(true)
  const form = useForm<Values>({ defaultValues: { dna: null, label: '', key: '', constructs: [blankConstruct()] } })
  const [constructs, dna] = useWatch({ control: form.control, name: ['constructs', 'dna'] })
  const drawn = useConstructs(constructs)
  const makeDna = useMakeDna()
  const [updateEntity] = useUpdateEntityMutation({ refetchQueries: REFETCH })
  const [updateKind] = useUpdateEntityKindMutation({ refetchQueries: REFETCH })

  const [options] = useDnaOptionsLazyQuery()
  const search = useCallback(
    async ({ search, values }: { search?: string; values?: (string | number)[] }) => {
      const { data, error } = await options({ variables: { search, values: values?.map(String) } })
      if (error) throw error
      return (data?.options ?? []).filter(({ encodes }) => encodes.length > 0)
    },
    [options]
  )
  const { data: picked } = useKindsDnaQuery({ variables: { ids: [dna ?? ''] }, skip: !dna })

  const name = 'entity' in host ? host.entity.name : host.kind.label
  const carried = 'entity' in host ? host.entity.carries : host.kind.bears.map(({ id }) => id)
  const { data: carriedKinds } = useKindsDnaQuery({ variables: { ids: [...carried] }, skip: carried.length === 0 })

  const chosen = useMemo<Dna[]>(
    () =>
      way === 'known'
        ? (picked?.entityKinds.flatMap(dnaIn) ?? [])
        : [{ kind: { id: '', key: '', label: '' }, cassettes: drawn.cassettes }],
    [way, picked, drawn]
  )
  const makes = useMemo(() => madeBy(chosen), [chosen])
  const saidLess = (carriedKinds?.entityKinds ?? []).filter(({ id }) => makes.has(id))

  // Its name follows what it is, until one is typed.
  const suggestion = dnaName(drawn.cassettes)
  const typed = !!form.formState.dirtyFields.label
  useEffect(() => {
    if (suggestion && !typed) form.setValue('label', suggestion, { shouldDirty: false })
  }, [suggestion, typed, form])

  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      const id = way === 'known' ? values.dna : await makeDna(values)
      if (!id) throw new Error('Pick the DNA, or describe a new one.')
      const instead = new Set(replace ? saidLess.map((kind) => kind.id) : [])
      if ('entity' in host) {
        const { column, carries } = host.entity
        return updateEntity({ variables: { input: { id: host.entity.id, attributes: { [column]: carriesWith(carries, id, instead) } } } })
      }
      const kept = behaviourInputsOf(host.kind).filter(({ bears }) => !bears || (bears !== id && !instead.has(bears)))
      return updateKind({ variables: { input: { id: host.kind.id, behaviours: [...kept, { bears: id }] } } })
    },
    { errorTitle: "Couldn't add the DNA" }
  )

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>{'entity' in host ? `DNA in ${name}` : `DNA every ${name} has`}</DialogTitle>
          <DialogDescription>
            What was put into it, and what is made from that. A channel can then show the protein, and it is found by it.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices compact label="Which DNA" options={WAYS} value={way} onChange={setWay} />
          {way === 'known' ? (
            <>
              <SearchField name="dna" label="DNA" placeholder="Camk2a-Cre, Thy1-GFP…" search={search} />
              {chosen.map(({ kind, cassettes }) => (
                <DnaCard key={kind.id} plain title={kind.label} cassettes={cassettes} />
              ))}
            </>
          ) : (
            <>
              <DnaFields />
              <NameFields placeholder="Camk2a-Cre" />
            </>
          )}
          {saidLess.length > 0 && (
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3 text-sm">
              <span className="grid gap-0.5">
                Say this instead of &ldquo;carries {saidLess.map(({ label }) => label).join(', ')}&rdquo;
                <span className="text-xs text-muted-foreground">The DNA already says that it makes it.</span>
              </span>
              <Switch checked={replace} onCheckedChange={setReplace} />
            </label>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Add
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}
