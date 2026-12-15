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
  EventCategory,
  useGetEventsQuery,
  useGetProjectQuery,
  usePinProjectMutation,
  useUnblindProjectMutation,
  AllocationStatus,
  BlindHide,
  type DetailProjectFragment,
  EntityGraphRootKind,
  useRemoveFromProjectMutation
} from '../api/graphql'
import { EntityGraphButton } from '../components/entitygraph/EntityGraphButton'
import { EntityCard, EventCard } from '../components/cards/KnowledgeCards'
import { ScalarTable } from '../components/entity/ScalarTable'
import { IconTile, OBJECT_ICON } from '../components/knowledge/icons'
import { InfoRail } from '../components/knowledge/InfoRail'
import { ObjectHeader, PageBody } from '../components/knowledge/ObjectHeader'
import { Chip, Panel, When } from '../components/knowledge/parts'
import { EventTable, MentionTable } from '../components/knowledge/tables'
import { ProjectMeasured } from '../components/lineage/MeasuredSection'
import { projectDesignLink } from '../components/project/links'
import { ReadoutPanel } from '../components/project/ReadoutPanel'
import { MIKRO_HELP } from '../help'

/** A sample as a card; × takes one added by hand back out (one joined by a rule, or a part, has none). */
const SampleCard = ({
  entity,
  onTakeOut
}: {
  entity: Parameters<typeof EntityCard>[0]['item']
  onTakeOut?: () => void
}) => (
  <div className="group/remove relative">
    <EntityCard item={entity} />
    {onTakeOut && (
      <Button
        variant="secondary"
        size="icon"
        className="absolute bottom-1.5 right-1.5 z-30 h-6 w-6 rounded-full opacity-0 group-hover/remove:opacity-100"
        onClick={onTakeOut}
        title="Take out of the project"
      >
        <X className="h-3 w-3" />
      </Button>
    )}
  </div>
)

const useTakeOut = (project: string) => {
  const [remove] = useRemoveFromProjectMutation({
    refetchQueries: ['GetProject', 'GetEntities', 'GetEntity']
  })
  return (entity: string) =>
    remove({ variables: { input: { project, entities: [entity] } } }).catch((error) =>
      reportError(error, "Couldn't take it out of the project")
    )
}

const AddSamples = ({ project }: { project: string }) => {
  const { openDialog } = useDialog()
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 text-xs"
      onClick={() => openDialog('addtoproject', { project }, { size: 'medium' })}
    >
      <PlusIcon className="mr-1 h-3 w-3" /> Add
    </Button>
  )
}

/** What a slot takes, and how full it is: "Mouse · 4 of 6–8 · 2 joined by rule". */
const slotLine = (slot: DetailProjectFragment['layout'][number]) => {
  const takes =
    [...slot.kinds.map((k) => k.label), ...slot.categories.map((c) => `any ${c.toLowerCase()}`)].join(', ') ||
    'anything'
  const wants =
    slot.max != null ? `${slot.min}–${slot.max}` : slot.min ? `at least ${slot.min}` : null
  return [
    takes,
    wants && `${slot.members.length} of ${wants}`,
    slot.include && `${slot.included.length} joined by rule`
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Its samples, one section per slot of its layout (Mice, Slices), named as the
 * slot is: what it takes, how full it is, the samples in it. A project without
 * a layout has one "Samples" section, with their parts on request.
 */
const Samples = ({ project }: { project: DetailProjectFragment }) => {
  const takeOut = useTakeOut(project.id)
  if (project.layout.length === 0) return <AllSamples project={project.id} />
  const byHand = new Set(project.entities.map((entity) => entity.id))
  return (
    <>
      {project.layout.map((slot) => {
        const short = slot.members.length < slot.min
        return (
          <Panel
            key={slot.key}
            title={slot.label ?? slot.key}
            count={slot.members.length}
            actions={<AddSamples project={project.id} />}
          >
            <p className={short ? 'mb-2 text-xs text-amber-600' : 'mb-2 text-xs text-muted-foreground'}>
              {slotLine(slot)}
            </p>
            {slot.members.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No samples yet. Press Add, or drag them onto the project.
              </p>
            ) : (
              <div className={CARD_FRAME_GRID}>
                {slot.members.map((entity) => (
                  <SampleCard
                    key={entity.id}
                    entity={entity}
                    onTakeOut={byHand.has(entity.id) ? () => takeOut(entity.id) : undefined}
                  />
                ))}
              </div>
            )}
          </Panel>
        )
      })}
    </>
  )
}

/** A project without a layout: every sample in one section, their parts on request. */
const AllSamples = ({ project }: { project: string }) => {
  const [withParts, setWithParts] = useState(false)
  const { data } = useGetEntitiesQuery({
    variables: {
      filters: { project: { project, inherited: withParts } },
      pagination: { limit: 500 }
    }
  })
  const takeOut = useTakeOut(project)
  const samples = data?.entities ?? []
  return (
    <Panel
      title="Samples"
      count={data?.entities.length}
      actions={
        <>
          <label className="mr-2 flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={withParts} onCheckedChange={setWithParts} /> with their parts
          </label>
          <AddSamples project={project} />
        </>
      }
    >
      {data && samples.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No samples yet. Press Add, or drag them onto the project.
        </p>
      ) : (
        <div className={CARD_FRAME_GRID}>
          {samples.map((entity) => (
            <SampleCard
              key={entity.id}
              entity={entity}
              onTakeOut={withParts ? undefined : () => takeOut(entity.id)}
            />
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
          ` Nor their ${project.blindAttributes.map((b) => `${b.kind.label} ${b.attributes.join(', ')}`).join('; ')}.`}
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
            `, and the ${project.blindAttributes.map((b) => `${b.attributes.join(', ')} of each ${b.kind.label}`).join('; ')}`}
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
  // What was done or happened in a table, what was measured as cards.
  const events = useGetEventsQuery({
    variables: {
      filters: { project, category: [EventCategory.Procedure, EventCategory.Occurrence] },
      pagination: { limit: 500 }
    }
  })
  const measurements = useGetEventsQuery({
    variables: { filters: { project, category: [EventCategory.Measurement] }, pagination: { limit: 200 } }
  })
  const done = events.data?.events
  const shown = measurements.data?.events ?? []
  return (
    <>
      <Panel title="Events" count={done?.length} flush>
        <EventTable
          loading={events.loading}
          rows={done}
          showProtocol
          empty="No events on its samples yet."
        />
      </Panel>
      {shown.length > 0 && (
        <Panel title="Measurements" count={shown.length}>
          <div className={CARD_FRAME_GRID}>
            {shown.map((measurement) => (
              <EventCard key={measurement.id} item={measurement} />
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
        empty="No data mentions its samples yet."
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
      crumbs={{ [project.id]: project.name }}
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
            {project.pinned ? 'Unpin from Knowledge' : 'Pin to Knowledge'}
          </PageAction>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() => openDialog('addtoproject', { project: project.id }, { size: 'medium' })}
          >
            Add samples
          </PageAction>
          <EntityGraphButton kind={EntityGraphRootKind.Project} id={project.id} view="relations" />
          <EntityGraphButton kind={EntityGraphRootKind.Project} id={project.id} view="lineage" />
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
                'Samples',
                `${project.entities.length} added, ${project.entityCount} with their parts`
              ],
              ['Pinned', project.pinned ? 'On Knowledge' : null],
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
          chips={
            <>
              <Chip>{project.entityCount} samples, with parts</Chip>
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
        <Samples project={project} />
        <Groups project={project} />
        <ReadoutPanel project={project.id} owned={project.owned} />
        <Blinding project={project} />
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
