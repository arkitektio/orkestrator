import { reportError } from '@/core/notify'
import { renderQueryState } from '@/core/layout/routes/queryState'
import { Sidebars } from '@/core/layout/Sidebars'
import {
  MikroArrayDataset,
  MikroAtlas,
  MikroAtlasStructure,
  MikroEntity,
  MikroScene
} from '@/core/linkers'
import { Button } from '@/core/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/core/ui/select'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  type PreviewEntityAtlasQuery,
  useCreateEntityAtlasSceneMutation,
  usePreviewEntityAtlasQuery,
  useSuggestedAtlasesQuery
} from '../api/graphql'
import { entityAtlasLink } from '../components/atlas/links'
import { StructureSwatch } from '../components/atlas/StructureBrowser'
import { Scene } from '../components/scene/Scene'
import { MIKRO_HELP } from '../help'

type View = PreviewEntityAtlasQuery['previewEntityAtlas']

/** Each dataset of the tree, and why it shows: placed in the frame, or only its regions lit. */
const DataSidebar = ({ view }: { view: View }) => (
  <div className="grid gap-2 p-3 text-sm">
    {view.data.length === 0 && (
      <p className="text-xs text-muted-foreground">
        No dataset of it or its parts is registered here yet: register one in the atlas.
      </p>
    )}
    {view.data.map((row) => (
      <div key={row.dataset.id} className="grid gap-0.5 rounded-md border p-2">
        <div className="flex items-baseline justify-between gap-2">
          <MikroArrayDataset.DetailLink
            object={row.dataset}
            className="truncate font-medium hover:underline"
          >
            {row.dataset.name}
          </MikroArrayDataset.DetailLink>
          <span className="shrink-0 text-xs text-muted-foreground">
            {row.placed ? 'placed' : 'region only'}
          </span>
        </div>
        {row.structures.length > 0 ? (
          <div className="flex flex-wrap gap-x-2 text-xs">
            {row.structures.map((structure) => (
              <MikroAtlasStructure.DetailLink
                key={structure.id}
                object={structure}
                className="flex items-center gap-1 hover:underline"
              >
                <StructureSwatch color={structure.color} />
                {structure.acronym}
              </MikroAtlasStructure.DetailLink>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Claims no region in this atlas.</p>
        )}
      </div>
    ))}
  </div>
)

const AtlasChoice = ({ entity, current }: { entity: string; current: string }) => {
  const navigate = useNavigate()
  const { data } = useSuggestedAtlasesQuery({ variables: { entity } })
  const atlases = data?.suggestedAtlases ?? []
  if (atlases.length < 2) return null
  return (
    <Select
      value={current}
      onValueChange={(atlas) => navigate(entityAtlasLink(entity, atlas), { replace: true })}
    >
      <SelectTrigger className="pointer-events-auto h-7 w-64 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {atlases.map((atlas) => (
          <SelectItem key={atlas.id} value={atlas.id}>
            {atlas.name}
            {atlas.version ? ` v${atlas.version}` : ''}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * An entity in its atlas: the template, the annotation with every region its tree's data
 * claims lit (and all below), and data drawn where it is placed. Built by the server and
 * saved nowhere until Save.
 */
export const EntityAtlasPage = () => {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const entity = id ?? ''
  const query = usePreviewEntityAtlasQuery({
    variables: { entity, atlas: params.get('atlas') ?? undefined },
    fetchPolicy: 'no-cache',
    errorPolicy: 'all'
  })
  const [create, { loading: saving }] = useCreateEntityAtlasSceneMutation()
  const view = query.data?.previewEntityAtlas

  if (!view) return renderQueryState(query) ?? null

  const save = () =>
    create({ variables: { input: { entity, atlas: view.atlas.id } } })
      .then(({ data }) => data && navigate(MikroScene.linkBuilder(data.createEntityAtlasScene.id)))
      .catch((error) => reportError(error, "Couldn't save the scene"))

  return (
    <Scene.Provider scene={view.scene}>
      <MikroEntity.ModelPage
        overlay
        object={{ id: entity }}
        help={MIKRO_HELP.atlas}
        title={view.scene.name}
        pageActions={
          <Button variant="outline" size="sm" disabled={saving} onClick={save}>
            Save as scene
          </Button>
        }
        additionalSidebars={
          <>
            <Sidebars.Tab label="Data">
              <DataSidebar view={view} />
            </Sidebars.Tab>
            <Sidebars.Tab label="Layers">
              <Scene.LayersSidebar />
            </Sidebars.Tab>
          </>
        }
        defaultSidebar="Data"
        sidebarKey="EntityAtlas"
        chat={false}
      >
        <div className="relative h-full w-full">
          <Scene.Viewport />
          <div className="dark pointer-events-none absolute left-3 top-3 z-40 flex w-[50%] flex-col gap-1 text-foreground">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              In the atlas · not saved
            </div>
            <MikroEntity.DetailLink
              object={{ id: entity }}
              className="pointer-events-auto truncate text-3xl font-semibold leading-tight hover:underline"
            >
              {view.scene.name}
            </MikroEntity.DetailLink>
            <MikroAtlas.DetailLink
              object={view.atlas}
              className="pointer-events-auto text-sm text-muted-foreground hover:underline"
            >
              {view.atlas.name}
              {view.atlas.species ? ` · ${view.atlas.species.label}` : ''}
            </MikroAtlas.DetailLink>
            <AtlasChoice entity={entity} current={view.atlas.id} />
          </div>
        </div>
      </MikroEntity.ModelPage>
    </Scene.Provider>
  )
}

export default EntityAtlasPage
