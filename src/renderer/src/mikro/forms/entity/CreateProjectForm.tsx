import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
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
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { useDesignProjectMutation } from '../../api/graphql'
import { projectDesignLink } from '../../components/project/links'

type Values = { name: string; description: string }

/**
 * A new project: its name, and nothing else. Making it opens its design page,
 * where what may be in it, its groups and who is kept blind are set. With
 * `entities` (opened from a selection), they are its first members.
 */
export const CreateProjectForm = ({ entities }: { entities?: string[] }) => {
  const navigate = useNavigate()
  const form = useForm<Values>({ defaultValues: { name: '', description: '' } })
  const [design] = useDesignProjectMutation({ refetchQueries: ['GetProjects', 'GetEntity'] })
  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      if (!values.name.trim()) throw new Error('Give it a name')
      const { data } = await design({
        variables: {
          input: {
            name: values.name.trim(),
            description: values.description || undefined,
            entities: entities?.length ? entities : undefined
          }
        }
      })
      return data?.designProject.id
    },
    {
      errorTitle: "Couldn't make the project",
      onSuccess: (id) => id && navigate(projectDesignLink(id))
    }
  )
  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>
            One piece of work, such as a study.
            {entities?.length ? ` It starts with the ${entities.length} selected.` : ''} Its design
            (what may be in it, its groups, who is kept blind) opens next, on its own page.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <StringField name="name" label="Name" placeholder="AIS development" />
          <StringField name="description" label="Description" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Create and design
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  )
}
