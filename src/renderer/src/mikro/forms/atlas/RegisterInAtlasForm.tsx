import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
import { GraphQLListSearchField } from '@/core/forms/GraphQLListSearchField'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/core/ui/select'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import {
  useAtlasDatasetOptionsLazyQuery,
  useClaimAtlasStructureMutation,
  useGetAtlasesQuery,
  useGetAtlasStructureQuery,
  useGetDatasetAtlasClaimsQuery,
  useSuggestedAtlasesQuery
} from '../../api/graphql'
import {
  type StructureRow,
  StructureBrowser,
  StructureSwatch
} from '../../components/atlas/StructureBrowser'

/** What one dataset is already registered within: a new region in the same atlas replaces it. */
const CurrentClaims = ({ dataset }: { dataset: string }) => {
  const { data } = useGetDatasetAtlasClaimsQuery({ variables: { dataset } })
  const claims = data?.atlasStructures ?? []
  if (claims.length === 0) return null
  return (
    <p className="text-xs text-muted-foreground">
      Now within{' '}
      {claims.map((claim, i) => (
        <span key={claim.id}>
          {i > 0 && ', '}
          <b>{claim.acronym}</b> ({claim.atlas.name})
        </span>
      ))}
      . Picking another region of the same atlas replaces it.
    </p>
  )
}

const Picked = ({ structure }: { structure?: StructureRow }) =>
  structure ? (
    <div className="flex min-w-0 items-center gap-1.5 text-sm">
      <StructureSwatch color={structure.color} />
      <span className="font-mono text-xs text-muted-foreground">{structure.acronym}</span>
      <span className="truncate font-medium">{structure.name}</span>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">Pick a region from the tree, or search for it.</p>
  )

/**
 * The region tier of atlas registration: these datasets lie within one structure.
 * Opened from datasets (pick the region) or from a structure (pick the datasets).
 */
export const RegisterInAtlasForm = ({
  datasets: given = [],
  atlas: givenAtlas,
  structure: givenStructure
}: {
  datasets?: string[]
  atlas?: string
  structure?: string
}) => {
  const form = useForm<{ datasets: string[] }>({ defaultValues: { datasets: given } })
  const atlases = useGetAtlasesQuery({
    variables: { pagination: { limit: 100 } },
    skip: !!givenAtlas
  })
  const [chosenAtlas, setChosenAtlas] = useState<string>()
  // The species' atlases for what the (first) dataset measures, the one its subject already uses first.
  const suggested = useSuggestedAtlasesQuery({
    variables: { dataset: given[0] },
    skip: !!givenAtlas || given.length === 0
  })
  const suggestion = suggested.data?.suggestedAtlases[0]
  const suggestedIds = new Set(suggested.data?.suggestedAtlases.map((a) => a.id))
  const options = [...(atlases.data?.atlases ?? [])].sort(
    (a, b) => Number(suggestedIds.has(b.id)) - Number(suggestedIds.has(a.id))
  )
  const atlas =
    givenAtlas ??
    chosenAtlas ??
    suggestion?.id ??
    (atlases.data?.atlases.length === 1 ? atlases.data.atlases[0].id : undefined)
  const fixed = useGetAtlasStructureQuery({
    variables: { id: givenStructure ?? '' },
    skip: !givenStructure
  })
  const [picked, setPicked] = useState<StructureRow>()
  const structure = picked ?? fixed.data?.atlasStructure
  const [searchDatasets] = useAtlasDatasetOptionsLazyQuery()
  const [claim] = useClaimAtlasStructureMutation({
    refetchQueries: ['GetDatasetAtlasClaims', 'GetAtlasStructureClaims']
  })

  const { submit, submitting } = useDialogSubmit(
    async ({ datasets }: { datasets: string[] }) => {
      if (!structure) throw new Error('Which region?')
      if (datasets.length === 0) throw new Error('Which datasets?')
      for (const dataset of datasets) {
        await claim({ variables: { input: { dataset, structure: structure.id } } })
      }
    },
    {
      errorTitle: "Couldn't register in the atlas",
      successMessage: structure ? `Registered within ${structure.acronym}` : undefined
    }
  )

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>Register in atlas</DialogTitle>
          <DialogDescription>
            Say which region of the atlas{' '}
            {given.length === 1 ? 'this dataset lies' : 'these datasets lie'} within. Pixel
            alignment (affine, deformable) comes later and keeps this as a check.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {given.length === 0 && (
            <GraphQLListSearchField name="datasets" label="Datasets" searchQuery={searchDatasets} />
          )}
          {given.length === 1 && <CurrentClaims dataset={given[0]} />}
          {!givenStructure && !givenAtlas && (atlases.data?.atlases.length ?? 0) > 1 && (
            <Select
              value={atlas}
              onValueChange={(value) => {
                setChosenAtlas(value)
                setPicked(undefined)
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Which atlas?" />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                    {option.version ? ` v${option.version}` : ''}
                    {option.species && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {option.species.label}
                      </span>
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {!chosenAtlas &&
            suggestion &&
            atlas === suggestion.id &&
            (atlases.data?.atlases.length ?? 0) > 1 && (
              <p className="-mt-2 text-xs text-muted-foreground">
                Suggested: a {suggestion.species?.label.toLowerCase()} atlas, from what{' '}
                {given.length === 1 ? 'it measures' : 'they measure'}.
              </p>
            )}
          {atlases.data?.atlases.length === 0 && !givenAtlas && (
            <p className="text-sm text-muted-foreground">
              No atlas yet. Import one with upload_brainglobe_atlas.py.
            </p>
          )}
          <Picked structure={structure} />
          {atlas && !givenStructure && (
            <StructureBrowser
              atlas={atlas}
              selected={structure?.id}
              onSelect={setPicked}
              className="h-80"
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !structure}>
            Register
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}
