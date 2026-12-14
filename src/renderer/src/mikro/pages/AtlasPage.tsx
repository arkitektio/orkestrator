import { asDetailQueryRoute } from '@/core/layout/routes/DetailQueryRoute'
import { useDialog } from '@/core/dialogs/registry'
import {
  MikroArrayDataset,
  MikroAtlas,
  MikroCoordinateSystem,
  MikroEntityKind,
  MikroTableDataset
} from '@/core/linkers'
import { Button } from '@/core/ui/button'
import { BrainCircuit, Pencil } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useGetAtlasQuery } from '../api/graphql'
import { AttributeServiceProvider } from '@/mikro/lib/attributes/AttributeServiceProvider'
import { atlasStructureLink } from '../components/atlas/links'
import { StructureBrowser } from '../components/atlas/StructureBrowser'
import { ObjectHeader } from '../components/knowledge/ObjectHeader'
import { Chip, IdChip, Panel, PropertyGrid, When } from '../components/knowledge/parts'
import { RegistryTable } from '../components/knowledge/RegistryTable'
import { MIKRO_HELP } from '../help'

export const AtlasTile = () => (
  <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/40">
    <BrainCircuit className="size-6 text-muted-foreground" />
  </div>
)

export const AtlasPage = asDetailQueryRoute(useGetAtlasQuery, ({ data }) => {
  const atlas = data.atlas
  const navigate = useNavigate()
  const { openDialog } = useDialog()
  return (
    <MikroAtlas.ModelPage
      object={atlas}
      title={atlas.name}
      help={MIKRO_HELP.atlas}
      crumbs={{ [atlas.id]: atlas.name }}
      actions={<MikroAtlas.Actions object={atlas} />}
      pageActions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openDialog('editatlas', { atlas }, { size: 'medium' })}
          >
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
          <MikroAtlas.ObjectButton alwaysShow object={atlas} />
        </>
      }
    >
      <ObjectHeader
        tile={<AtlasTile />}
        title={atlas.name}
        chips={
          <>
            {atlas.species && <Chip>{atlas.species.label}</Chip>}
            {atlas.version && <Chip>v{atlas.version}</Chip>}
            {atlas.reference && <IdChip value={atlas.reference} />}
          </>
        }
        meta={
          <>
            Made <When at={atlas.createdAt} />
          </>
        }
      />
      <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="Structures">
          <AttributeServiceProvider>
            <StructureBrowser
              table={atlas.structureTable}
              className="h-[60vh]"
              onSelect={(structure) => navigate(atlasStructureLink(atlas.id, structure.index))}
            />
          </AttributeServiceProvider>
        </Panel>
        <div className="grid content-start gap-4">
          <Panel title="Fields">
            <PropertyGrid
              columns={1}
              rows={[
                [
                  'Species',
                  atlas.species ? (
                    <MikroEntityKind.DetailLink
                      key="species"
                      object={atlas.species}
                      className="hover:underline"
                    >
                      {atlas.species.label}
                    </MikroEntityKind.DetailLink>
                  ) : (
                    <span key="species" className="text-muted-foreground">
                      Not set: data can't find this atlas by its subject.
                    </span>
                  )
                ],
                [
                  'Frame',
                  <MikroCoordinateSystem.DetailLink
                    key="frame"
                    object={atlas.frame}
                    className="hover:underline"
                  >
                    {atlas.frame.name}
                  </MikroCoordinateSystem.DetailLink>
                ],
                [
                  'Structure table',
                  atlas.structureTable && (
                    <MikroTableDataset.DetailLink
                      key="table"
                      object={atlas.structureTable}
                      className="hover:underline"
                    >
                      {atlas.structureTable.name}
                    </MikroTableDataset.DetailLink>
                  )
                ],
                ['Description', atlas.description],
                ['Source', atlas.source]
              ]}
            />
          </Panel>
          <Panel title="Volumes" count={atlas.volumes.length} flush>
            <RegistryTable
              rows={atlas.volumes}
              rowKey={(volume) => volume.id}
              empty="No volume yet."
              columns={[
                {
                  key: 'dataset',
                  header: 'Dataset',
                  cell: (volume) => (
                    <MikroArrayDataset.Smart object={volume.dataset}>
                      <MikroArrayDataset.DetailLink
                        object={volume.dataset}
                        className="hover:underline"
                      >
                        {volume.dataset.name}
                      </MikroArrayDataset.DetailLink>
                    </MikroArrayDataset.Smart>
                  )
                },
                {
                  key: 'role',
                  header: 'Role',
                  cell: (volume) => <Chip>{volume.role.toLowerCase()}</Chip>
                },
                {
                  key: 'resolution',
                  header: 'µm',
                  className: 'w-14',
                  cell: (volume) => volume.resolution ?? ''
                }
              ]}
            />
          </Panel>
        </div>
      </div>
    </MikroAtlas.ModelPage>
  )
})

export default AtlasPage
