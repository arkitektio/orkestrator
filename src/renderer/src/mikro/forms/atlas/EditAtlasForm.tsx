import { useGraphQLDialog } from '@/core/dialogs/useGraphQLDialog'
import { CreateableSearchField } from '@/core/forms/CreateableSearchField'
import { Button } from '@/core/ui/button'
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/core/ui/dialog'
import { Form } from '@/core/ui/form'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { useCallback } from 'react'
import { useForm } from 'react-hook-form'
import {
  type DetailAtlasFragment,
  KindCategory,
  useEnsureEntityKindMutation,
  useEntityKindOptionsLazyQuery,
  useSpecimenKindOptionsLazyQuery,
  useUpdateAtlasMutation
} from '../../api/graphql'
import { kindKeyOf } from '../../components/entity/mentionTargets'

type SearchArgs = { search?: string; values?: (string | number)[] }

/** Specimen kinds (Mouse, Human); typing a new one makes it a specimen. */
const useSpeciesPicker = () => {
  const [searchKinds] = useSpecimenKindOptionsLazyQuery()
  const [lookupKinds] = useEntityKindOptionsLazyQuery()
  const [ensure] = useEnsureEntityKindMutation({ refetchQueries: ['GetEntityKinds'] })
  const search = useCallback(
    async ({ search, values }: SearchArgs) => {
      // The current species shows whatever its category; only typed search is specimens-only.
      const run = values ? lookupKinds : searchKinds
      const { data, error } = await run({ variables: { search, values: values?.map(String) } })
      if (error) throw error
      return data?.options ?? []
    },
    [searchKinds, lookupKinds]
  )
  const create = useCallback(
    async (label: string) => {
      const key = kindKeyOf(label)
      if (!key) throw new Error(`Name the species with letters: ${JSON.stringify(label)}`)
      const { data } = await ensure({
        variables: { input: { key, label, category: KindCategory.Specimen } }
      })
      if (!data) throw new Error(`${label} wasn't made`)
      return data.ensureEntityKind.id
    },
    [ensure]
  )
  return { search, create }
}

type Values = {
  name: string
  version: string
  description: string
  source: string
  species: string | null
}

/** Rename or redescribe an atlas, and say which species it maps. */
export const EditAtlasForm = ({ atlas }: { atlas: DetailAtlasFragment }) => {
  const [update] = useUpdateAtlasMutation({
    refetchQueries: ['GetAtlas', 'GetAtlases', 'SuggestedAtlases']
  })
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't change the atlas" })
  const species = useSpeciesPicker()
  const form = useForm<Values>({
    defaultValues: {
      name: atlas.name,
      version: atlas.version ?? '',
      description: atlas.description ?? '',
      source: atlas.source ?? '',
      species: atlas.species?.id ?? null
    }
  })
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((v) =>
          submit({
            variables: {
              input: {
                id: atlas.id,
                name: v.name,
                version: v.version || undefined,
                description: v.description || undefined,
                source: v.source || undefined,
                species: v.species ?? null
              }
            }
          })
        )}
      >
        <DialogHeader>
          <DialogTitle>Edit {atlas.name}</DialogTitle>
          <DialogDescription>
            Its species is how data finds it: a slice of Mouse 7 is offered the mouse atlases first.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <CreateableSearchField
            name="species"
            label="Species"
            description="The kind of subject it maps (Mouse, Human). Entities find it up their part_of chain."
            search={species.search}
            create={species.create}
          />
          <StringField name="name" label="Name" />
          <StringField name="version" label="Version" />
          <StringField name="description" label="Description" />
          <StringField name="source" label="Source" description="A URL or a citation." />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
