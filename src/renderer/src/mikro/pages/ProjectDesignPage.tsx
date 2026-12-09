import { asDetailQueryRoute } from '@/core/layout/routes/DetailQueryRoute'
import { Sidebars } from '@/core/layout/Sidebars'
import { MikroProject } from '@/core/linkers'
import { reportError } from '@/core/notify/reportError'
import { Button } from '@/core/ui/button'
import { Form } from '@/core/ui/form'
import { PageAction } from '@/core/ui/page-action'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { Check, EyeOff, LayoutGrid, Split, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { useDesignProjectMutation, useGetProjectDesignQuery } from '../api/graphql'
import { IconTile, OBJECT_ICON } from '../components/knowledge/icons'
import { ObjectHeader, PageBody } from '../components/knowledge/ObjectHeader'
import { Panel } from '../components/knowledge/parts'
import {
  BlindingSection,
  DesignPreview,
  type DesignValues,
  GroupsSection,
  LayoutSection,
  MembersSection,
  designInputOf,
  designValuesOf
} from '../components/project/design'
import { MIKRO_HELP } from '../help'

const Heading = ({ icon: Icon, children }: { icon: typeof LayoutGrid; children: string }) => (
  <span className="flex items-center gap-1.5">
    <Icon className="size-3.5" />
    {children}
  </span>
)

/**
 * A project's design, on a page of its own: what may be in it, how its members
 * sort into groups, who is kept blind, and members added by hand, one section
 * under the other. What the design would do (slot fill, group sizes, or why
 * the server refuses it) follows every change in the Preview tab.
 */
export const ProjectDesignPage = asDetailQueryRoute(useGetProjectDesignQuery, ({ data }) => {
  const project = data.project
  const navigate = useNavigate()
  const back = () => navigate(MikroProject.linkBuilder(project.id))
  const form = useForm<DesignValues>({ defaultValues: designValuesOf(project) })
  useEffect(() => form.reset(designValuesOf(project)), [project, form])
  const values = useWatch({ control: form.control }) as DesignValues
  const input = useMemo(() => designInputOf(values, project.id), [values, project.id])
  const already = project.blindings.filter((b) => !b.unblindedAt).map((b) => b.sub)

  const [design] = useDesignProjectMutation({
    refetchQueries: ['GetProjects', 'GetProject', 'GetProjectDesign', 'GetEntity']
  })
  const [saving, setSaving] = useState(false)
  const save = form.handleSubmit(async (raw) => {
    if (!raw.name.trim()) {
      reportError(new Error('Give it a name'), "Couldn't save the design")
      return
    }
    setSaving(true)
    try {
      await design({
        variables: {
          input: { ...designInputOf(raw, project.id), blind: raw.blind.length ? raw.blind : undefined }
        }
      })
      back()
    } catch (error) {
      reportError(error, "Couldn't save the design")
    } finally {
      setSaving(false)
    }
  })

  return (
    <MikroProject.ModelPage
      object={project}
      title={`Design · ${project.name}`}
      help={MIKRO_HELP.projectDesign}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<X className="h-4 w-4" />} onClick={back}>
            Cancel
          </PageAction>
          <PageAction alwaysShow size="sm" icon={<Check className="h-4 w-4" />} onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving…' : 'Save Design'}
          </PageAction>
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Preview">
          <div className="flex flex-col gap-3 overflow-y-auto p-4">
            <p className="text-xs text-muted-foreground">
              What this design would do with the project's members, as of now. Nothing is saved
              until you press Save Design.
            </p>
            <DesignPreview input={input} />
          </div>
        </Sidebars.Tab>
      }
      defaultSidebar="Preview"
      sidebarKey="ProjectDesign"
    >
      <Form {...form}>
        <form onSubmit={save}>
          <PageBody>
            <ObjectHeader
              tile={<IconTile icon={OBJECT_ICON.project} size="lg" />}
              title={`Design of ${project.name}`}
              trail={
                <>
                  <MikroProject.ListLink className="hover:text-foreground hover:underline">
                    Projects
                  </MikroProject.ListLink>
                  <span>/</span>
                  <MikroProject.DetailLink object={project} className="hover:text-foreground hover:underline">
                    {project.name}
                  </MikroProject.DetailLink>
                </>
              }
              meta="What may be in it, how its members are grouped, who is kept blind."
            />
            <Panel title="Basics">
              <div className="grid gap-3 sm:grid-cols-2">
                <StringField name="name" label="Name" placeholder="AIS development" />
                <StringField name="description" label="Description" />
              </div>
            </Panel>
            <Panel title={<Heading icon={LayoutGrid}>Layout</Heading>}>
              <LayoutSection />
            </Panel>
            <Panel title={<Heading icon={Split}>Groups</Heading>}>
              <GroupsSection />
            </Panel>
            <Panel title={<Heading icon={EyeOff}>Blinding</Heading>}>
              <BlindingSection already={already} />
            </Panel>
            <Panel title={<Heading icon={UserPlus}>Add members</Heading>}>
              <MembersSection />
            </Panel>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={back}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save design'}
              </Button>
            </div>
          </PageBody>
        </form>
      </Form>
    </MikroProject.ModelPage>
  )
})

export default ProjectDesignPage
