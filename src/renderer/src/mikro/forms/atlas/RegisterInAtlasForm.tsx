import { useDialog } from '@/core/dialogs/registry'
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
import { AttributeServiceProvider } from '@/mikro/lib/attributes/AttributeServiceProvider'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import {
  useAtlasDatasetOptionsLazyQuery,
  useClaimAtlasStructureMutation,
  useGetAtlasQuery,
  useGetAtlasesQuery,
  useGetDatasetAtlasClaimsQuery,
  useSuggestedAtlasesQuery
} from '../../api/graphql'
import { AtlasClaims } from '../../components/atlas/AtlasClaims'
import { AtlasRegistrationActions } from '../../components/atlas/AtlasRegistrationActions'
import {
  type StructureRow,
  StructureBrowser,
  StructureSwatch
} from '../../components/atlas/StructureBrowser'
import { useStructureTree } from '../../components/atlas/useStructureTree'

/** What one dataset is already registered within: a new region in the same atlas replaces it. */
const CurrentClaims = ({ dataset }: { dataset: string }) => {
  const { data } = useGetDatasetAtlasClaimsQuery({ variables: { dataset } })
  const claimed = (data?.atlases ?? []).filter((atlas) => atlas.claims.length > 0)
  if (claimed.length === 0) return null
  return (
    <div className="grid gap-1 text-xs text-muted-foreground">
      Now within:
      {claimed.map((atlas) => (
        <AtlasClaims key={atlas.id} atlas={atlas} indices={atlas.claims} showAtlas />
      ))}
      <span>Picking another region of the same atlas replaces it.</span>
    </div>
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
export const RegisterInAtlasForm = (props: {
  datasets?: string[]
  atlas?: string
  structure?: number
}) => (
  <AttributeServiceProvider>
    <Register {...props} />
  </AttributeServiceProvider>
)

const Register = ({
  datasets: given = [],
  atlas: givenAtlas,
  structure: givenStructure
}: {
  datasets?: string[]
  atlas?: string
  structure?: number
}) => {
  const form = useForm<{ datasets: string[] }>({ defaultValues: { datasets: given } })
  const { closeDialog } = useDialog()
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
  const atlasRow =
    atlases.data?.atlases.find((a) => a.id === atlas) ??
    suggested.data?.suggestedAtlases.find((a) => a.id === atlas)
  const fixedAtlas = useGetAtlasQuery({ variables: { id: givenAtlas ?? '' }, skip: !givenAtlas })
  const table = (givenAtlas ? fixedAtlas.data?.atlas : atlasRow)?.structureTable
  const { tree } = useStructureTree(table)
  const [picked, setPicked] = useState<StructureRow>()
  const structure =
    picked ?? (givenStructure !== undefined ? tree?.byIndex.get(givenStructure) : undefined)
  const [searchDatasets] = useAtlasDatasetOptionsLazyQuery()
  const [claim] = useClaimAtlasStructureMutation({
    refetchQueries: ['GetDatasetAtlasClaims', 'GetAtlasClaimedDatasets']
  })

  const { submit, submitting } = useDialogSubmit(
    async ({ datasets }: { datasets: string[] }) => {
      if (!structure || !atlas) throw new Error('Which region?')
      if (datasets.length === 0) throw new Error('Which datasets?')
      for (const dataset of datasets) {
        await claim({
          variables: {
            input: { dataset, atlas, index: structure.index, name: structure.acronym }
          }
        })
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
          {givenStructure === undefined && !givenAtlas && (atlases.data?.atlases.length ?? 0) > 1 && (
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
          {given.length === 1 && atlas && (
            // A registration function (an aligner, a region classifier) does it for one
            // dataset; the tree below is saying it by hand.
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Run a registration</span>
              <AtlasRegistrationActions dataset={given[0]} atlas={atlas} onDone={closeDialog} />
              <span className="pt-2 text-xs font-medium text-muted-foreground">Or say the region</span>
            </div>
          )}
          <Picked structure={structure} />
          {atlas && givenStructure === undefined && (
            <StructureBrowser
              table={table}
              selected={structure?.index}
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
