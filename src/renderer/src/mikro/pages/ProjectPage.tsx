import { useDialog } from '@/core/dialogs/registry'
import { asDetailQueryRoute } from '@/core/layout/routes/DetailQueryRoute'
import { Sidebars } from '@/core/layout/Sidebars'
import { StructureDisplay } from '@/core/smart/display/StructureDisplay'
import { MikroProject } from '@/core/linkers'
import { reportError } from '@/core/notify'
import { Button } from '@/core/ui/button'
import { CARD_FRAME_GRID } from '@/core/ui/card-frame'
import { PageAction } from '@/core/ui/page-action'
import { Switch } from '@/core/ui/switch'
import { Eye, EyeOff, LayoutGrid, Pin, PinOff, PlusIcon, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useGetEntitiesQuery,
  useGetInstanceMentionsQuery,
  useGetMeasurementEventsQuery,
  useGetProjectQuery,
  useGetProtocolEventsQuery,
  usePinProjectMutation,
  useUnblindProjectMutation,
  AllocationStatus,
  BlindHide,
  type DetailProjectFragment,
  useRemoveFromProjectMutation
} from '../api/graphql'
import { EntityCard, MeasurementEventCard } from '../components/cards/KnowledgeCards'
import { ScalarTable } from '../components/entity/ScalarTable'
import { IconTile, OBJECT_ICON } from '../components/knowledge/icons'
import { InfoRail } from '../components/knowledge/InfoRail'
import { ObjectHeader, PageBody } from '../components/knowledge/ObjectHeader'
import { Chip, Panel, When } from '../components/knowledge/parts'
import { EventTable, MentionTable } from '../components/knowledge/tables'
import { ProjectMeasured } from '../components/lineage/MeasuredSection'
import { projectDesignLink } from '../components/project/links'
import { MIKRO_HELP } from '../help'

/** Its entities as cards; × takes one added by hand back out (its parts come along, so they have none). */
const Entities = ({ project }: { project: string }) => {
  const { openDialog } = useDialog()
  const [withParts, setWithParts] = useState(false)
  const { data } = useGetEntitiesQuery({
    variables: {
      filters: { project: { project, inherited: withParts } },
      pagination: { limit: 500 }
    }
  })
  const [remove] = useRemoveFromProjectMutation({
    refetchQueries: ['GetProject', 'GetEntities', 'GetEntity']
  })
  const takeOut = (entity: string) =>
    remove({ variables: { input: { project, entities: [entity] } } }).catch((error) =>
      reportError(error, "Couldn't take it out of the project")
    )
  const entities = data?.entities ?? []
  return (
    <Panel
      title="Entities"
      count={data?.entities.length}
      actions={
        <>
          <label className="mr-2 flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={withParts} onCheckedChange={setWithParts} /> with their parts
          </label>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => openDialog('addtoproject', { project }, { size: 'medium' })}
          >
            <PlusIcon className="mr-1 h-3 w-3" /> Add
          </Button>
        </>
      }
    >
      {data && entities.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing added yet. Press Add, or drag entities onto the project.
        </p>
      ) : (
        <div className={CARD_FRAME_GRID}>
          {entities.map((entity) => (
            <div key={entity.id} className="group/remove relative">
              <EntityCard item={entity} />
              {!withParts && (
                <Button
                  variant="secondary"
                  size="icon"
                  className="absolute bottom-1.5 right-1.5 z-30 h-6 w-6 rounded-full opacity-0 group-hover/remove:opacity-100"
                  onClick={() => takeOut(entity.id)}
                  title="Take out of the project"
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}

/** Who is kept blind, for its owner: lift it one person at a time, or for all from the page actions. */
const Blinding = ({ project }: { project: DetailProjectFragment }) => {
  const [unblind] = useUnblindProjectMutation({ refetchQueries: ['GetProject'] })
  if (!project.owned || project.blindings.length === 0) return null
  const lift = (sub: string) =>
    unblind({ variables: { input: { project: project.id, subs: [sub] } } }).catch((error) =>
      reportError(error, "Couldn't unblind")
    )
  return (
    <Panel title="Blinding" count={project.blindings.filter((b) => !b.unblindedAt).length}>
      <p className="mb-2 text-xs text-muted-foreground">
        {project.codeNames ? 'Members by code. ' : 'Members by name. '}
        {project.blindTo.length
          ? `Kept from them: ${project.blindTo.map((b) => `${b.protocol.name} (${b.hide === BlindHide.All ? 'whole events' : 'what was used'})`).join(', ')}.`
          : 'No protocol is kept from them.'}
        {project.blindAttributes.length > 0 &&
          ` Nor their ${project.blindAttributes.map((b) => `${b.kind.key} ${b.attributes.join(', ')}`).join('; ')}.`}
      </p>
      <div className="grid gap-1">
        {project.blindings.map((b) => (
          <div key={b.id} className="flex items-center gap-2 text-sm">
            <StructureDisplay identifier="@lok/user" id={b.sub} variant="chip" fallback={b.sub} />
            <span className="text-xs text-muted-foreground">
              blind since {new Date(b.blindedAt).toLocaleDateString()}
              {b.unblindedAt && `, lifted ${new Date(b.unblindedAt).toLocaleDateString()}`}
            </span>
            {!b.unblindedAt && (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 text-xs"
                onClick={() => lift(b.sub)}
              >
                <Eye className="mr-1 h-3 w-3" /> Unblind
              </Button>
            )}
          </div>
        ))}
      </div>
    </Panel>
  )
}

/** Its slots: what may be in it, how full each is, how many joined by rule. */
const Layout = ({ project }: { project: DetailProjectFragment }) =>
  project.layout.length === 0 ? null : (
    <Panel title="Layout" count={project.layout.length}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {project.layout.map((slot) => {
          const full = slot.max != null && slot.members.length >= slot.max
          const short = slot.members.length < slot.min
          return (
            <div key={slot.key} className="rounded-lg border border-border/60 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{slot.label ?? slot.key}</span>
                <span
                  className={
                    short
                      ? 'text-xs text-amber-600'
                      : full
                        ? 'text-xs text-foreground'
                        : 'text-xs text-muted-foreground'
                  }
                >
                  {slot.members.length}
                  {slot.max != null
                    ? ` / ${slot.min}–${slot.max}`
                    : slot.min
                      ? ` / ≥${slot.min}`
                      : ''}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {[...slot.kinds, ...slot.categories.map((c) => `any ${c.toLowerCase()}`)].join(
                  ', '
                ) || 'anything'}
                {slot.include && ` · ${slot.included.length} joined by rule`}
              </p>
            </div>
          )
        })}
      </div>
    </Panel>
  )

/** Its groups as columns of members, sorted by recorded events; members in none or several flagged. */
const Groups = ({ project }: { project: DetailProjectFragment }) => {
  if (project.blinded) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm">
        <EyeOff className="h-4 w-4 text-amber-600" />
        <span>
          You are blind to this project: {project.codeNames ? 'its members show by code, ' : ''}its
          groups are hidden
          {project.blindTo.length > 0 &&
            `, and so is ${project.blindTo.map((b) => `${b.hide === BlindHide.All ? 'every event of' : 'what was used in'} ${b.protocol.name}`).join(', ')}`}
          {project.blindAttributes.length > 0 &&
            `, and the ${project.blindAttributes.map((b) => `${b.attributes.join(', ')} of each ${b.kind.key}`).join('; ')}`}
          .
        </span>
        sorted them are hidden.
      </div>
    )
  }
  if (project.groups.length === 0) return null
  const unassigned = project.allocation.filter((a) => a.status === AllocationStatus.Unassigned)
  const conflicts = project.allocation.filter((a) => a.status === AllocationStatus.Conflict)
  return (
    <Panel title="Groups" count={project.groups.length}>
      <div
        className="grid gap-3"
        style={{
          gridTemplateColumns: `repeat(${Math.min(project.groups.length, 4)}, minmax(0, 1fr))`
        }}
      >
        {project.groups.map((group) => (
          <div key={group.key} className="grid content-start gap-2">
            <span className="text-sm font-medium">
              {group.label ?? group.key}{' '}
              <span className="text-muted-foreground">· {group.members.length}</span>
            </span>
            {group.members.map((entity) => (
              <EntityCard key={entity.id} item={entity} />
            ))}
          </div>
        ))}
      </div>
      {(unassigned.length > 0 || conflicts.length > 0) && (
        <div className="mt-3 grid gap-1 text-sm">
          {unassigned.length > 0 && (
            <p className="text-amber-600">
              In no group: {unassigned.map((a) => a.entity.name).join(', ')}
            </p>
          )}
          {conflicts.length > 0 && (
            <p className="text-destructive">
              In several:{' '}
              {conflicts.map((a) => `${a.entity.name} (${a.groups.join(', ')})`).join('; ')}
            </p>
          )}
        </div>
      )}
    </Panel>
  )
}

const Runs = ({ project }: { project: string }) => {
  const events = useGetProtocolEventsQuery({
    variables: { filters: { project, current: true }, pagination: { limit: 500 } }
  })
  const measurements = useGetMeasurementEventsQuery({
    variables: { filters: { project, current: true }, pagination: { limit: 200 } }
  })
  const shown = measurements.data?.measurementEvents ?? []
  return (
    <>
      <Panel title="Events" count={events.data?.protocolEvents.length} flush>
        <EventTable
          loading={events.loading}
          rows={events.data?.protocolEvents}
          showProtocol
          empty="No events on its entities yet."
        />
      </Panel>
      {shown.length > 0 && (
        <Panel title="Measurements" count={shown.length}>
          <div className={CARD_FRAME_GRID}>
            {shown.map((measurement) => (
              <MeasurementEventCard key={measurement.id} item={measurement} />
            ))}
          </div>
        </Panel>
      )}
    </>
  )
}

const Data = ({ project }: { project: string }) => {
  const { data, loading } = useGetInstanceMentionsQuery({
    variables: { filters: { project }, pagination: { limit: 500 } }
  })
  return (
    <Panel title="Data" count={data?.instanceMentions.length} flush>
      <MentionTable
        loading={loading}
        rows={data?.instanceMentions}
        empty="No data mentions its entities yet."
      />
    </Panel>
  )
}

export const ProjectPage = asDetailQueryRoute(useGetProjectQuery, ({ data }) => {
  const project = data.project
  const { openDialog } = useDialog()
  const navigate = useNavigate()
  const [pin, { loading: pinning }] = usePinProjectMutation({ refetchQueries: ['GetProjects'] })
  const togglePin = () =>
    pin({ variables: { id: project.id, pin: !project.pinned } }).catch((error) =>
      reportError(error, "Couldn't pin the project")
    )
  const [unblind] = useUnblindProjectMutation({ refetchQueries: ['GetProject'] })
  const blind = project.blindings.filter((b) => !b.unblindedAt)
  const unblindAll = () =>
    unblind({ variables: { input: { project: project.id } } }).catch((error) =>
      reportError(error, "Couldn't unblind")
    )

  return (
    <MikroProject.ModelPage
      object={project}
      title={project.name}
      help={MIKRO_HELP.project}
      actions={<MikroProject.Actions object={project} />}
      pageActions={
        <>
          <PageAction
            alwaysShow
            size="sm"
            icon={project.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            onClick={togglePin}
            disabled={pinning}
          >
            {project.pinned ? 'Unpin from Home' : 'Pin to Home'}
          </PageAction>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() => openDialog('addtoproject', { project: project.id }, { size: 'medium' })}
          >
            Add Entities
          </PageAction>
          {project.owned && (
            <PageAction
              alwaysShow
              size="sm"
              icon={<LayoutGrid className="h-4 w-4" />}
              onClick={() => navigate(projectDesignLink(project.id))}
            >
              Design
            </PageAction>
          )}
          {project.owned && blind.length > 0 && (
            <PageAction
              alwaysShow
              size="sm"
              icon={<Eye className="h-4 w-4" />}
              onClick={unblindAll}
            >
              Unblind all
            </PageAction>
          )}
          <MikroProject.ObjectButton alwaysShow object={project} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={project.name}
            description={project.description}
            rows={[
              ['Members', String(project.members)],
              [
                'Entities',
                `${project.entities.length} added, ${project.entityCount} with their parts`
              ],
              ['Pinned', project.pinned ? 'On your home' : null],
              [
                'Blinded',
                project.blinded
                  ? 'You see it by code'
                  : blind.length
                    ? `${blind.length} ${blind.length === 1 ? 'person' : 'people'}, since ${new Date(blind[blind.length - 1].blindedAt).toLocaleDateString()}`
                    : null
              ],
              [
                'Unblinded',
                project.blindings.some((b) => b.unblindedAt)
                  ? `${project.blindings.filter((b) => b.unblindedAt).length} lifted, recorded`
                  : null
              ],
              ['Made', <When key="made" at={project.createdAt} />]
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="ProjectDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={OBJECT_ICON.project} size="lg" />}
          title={project.name}
          trail={
            <MikroProject.ListLink className="hover:text-foreground hover:underline">
              Projects
            </MikroProject.ListLink>
          }
          chips={
            <>
              <Chip>{project.entityCount} entities, with parts</Chip>
              {project.pinned && (
                <Chip>
                  <Pin className="h-3 w-3" /> Pinned
                </Chip>
              )}
            </>
          }
        >
          {project.description && (
            <p className="line-clamp-2 max-w-prose text-sm text-muted-foreground">
              {project.description}
            </p>
          )}
        </ObjectHeader>
        <Layout project={project} />
        <Groups project={project} />
        <Blinding project={project} />
        <Entities project={project.id} />
        <Runs project={project.id} />
        <Data project={project.id} />
        {project.scalars.length > 0 && (
          <Panel title="Scalars" count={project.scalars.length}>
            <ScalarTable scalars={project.scalars} />
          </Panel>
        )}

        <ProjectMeasured id={project.id} />
      </PageBody>
    </MikroProject.ModelPage>
  )
})

export default ProjectPage
