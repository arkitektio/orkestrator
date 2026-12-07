import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { GraphQLListSearchField } from "@/core/forms/GraphQLListSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useCallback } from "react";
import { useForm } from "react-hook-form";
import {
  useAddToProjectMutation,
  useCreateProjectMutation,
  useEntityOptionsLazyQuery,
  useProjectOptionsLazyQuery,
} from "../../api/graphql";

type Values = { project?: string; entities: string[] };

/** Add entities to a project: from a project's page (pick entities) or from a selection (pick the project). */
export const AddToProjectForm = ({ project, entities = [] }: { project?: string; entities?: string[] }) => {
  const [add] = useAddToProjectMutation({ refetchQueries: ["GetProject", "GetProjects", "GetEntities", "GetEntity"] });
  const submit = useGraphQLDialog(add, { errorTitle: "Couldn't add to the project" });
  const [searchEntities] = useEntityOptionsLazyQuery();
  const [searchProjects] = useProjectOptionsLazyQuery();
  const [createProject] = useCreateProjectMutation({ refetchQueries: ["GetProjects"] });
  const form = useForm<Values>({ defaultValues: { project, entities } });

  const search = useCallback(
    async ({ search, values }: { search?: string; values?: (string | number)[] }) => {
      const { data, error } = await searchProjects({ variables: { search, values: values?.map(String) } });
      if (error) throw error;
      return data?.options ?? [];
    },
    [searchProjects],
  );
  const create = useCallback(
    async (name: string) => {
      const { data } = await createProject({ variables: { input: { name } } });
      if (!data) throw new Error(`The project ${name} wasn't made`);
      return data.createProject.id;
    },
    [createProject],
  );

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => {
          if (!values.project) {
            form.setError("project", { message: "Which project?" });
            return;
          }
          if (!values.entities.length) {
            form.setError("entities", { message: "Pick at least one entity" });
            return;
          }
          return submit({ variables: { input: { project: values.project, entities: values.entities } } });
        })}
      >
        <DialogHeader>
          <DialogTitle>Add to project</DialogTitle>
          <DialogDescription>Their parts come along: adding a mouse adds its slices and cells.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {!project && (
            <CreateableSearchField name="project" label="Project" description="Type a new name to make one." search={search} create={create} />
          )}
          <GraphQLListSearchField name="entities" label="Entities" searchQuery={searchEntities} />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Add</Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
