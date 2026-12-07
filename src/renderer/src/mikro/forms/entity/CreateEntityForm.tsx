import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useForm } from "react-hook-form";
import { type CreateEntityInput, useCreateEntityMutation, useEntityOptionsLazyQuery } from "../../api/graphql";
import { useKindPicker } from "../../components/entity/pickers";

/** A new thing; `kind` and `partOf` prefill from where it was asked for. */
export const CreateEntityForm = ({ kind, partOf }: { kind?: string; partOf?: string }) => {
  const [create] = useCreateEntityMutation({ refetchQueries: ["GetEntities", "GetEntity"] });
  const submit = useGraphQLDialog(create, { errorTitle: "Couldn't make the entity" });
  const kinds = useKindPicker();
  const [searchEntities] = useEntityOptionsLazyQuery();
  const form = useForm<CreateEntityInput>({ defaultValues: { name: "", kind, partOf } });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((input) => {
          if (!input.kind) {
            form.setError("kind", { message: "Pick a kind" });
            return;
          }
          return submit({ variables: { input: { ...input, reference: input.reference || undefined } } });
        })}
      >
        <DialogHeader>
          <DialogTitle>New entity</DialogTitle>
          <DialogDescription>One thing in the world: a mouse, a slice, a cell.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <StringField name="name" label="Name" placeholder="Mouse 7" />
          <CreateableSearchField name="kind" label="Kind" description="Type to make a new kind." search={kinds.search} create={kinds.create} />
          <GraphQLSearchField name="partOf" label="Part of" description="The one thing it is part of, if any." searchQuery={searchEntities} />
          <StringField name="reference" label="Reference" description="An outside id (an animal's ear tag); naming one twice returns the same entity." />
          <StringField name="description" label="Description" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Create</Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
