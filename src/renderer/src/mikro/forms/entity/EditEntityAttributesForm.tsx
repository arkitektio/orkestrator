import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useForm } from "react-hook-form";
import { type ParameterFragment, useUpdateEntityMutation } from "../../api/graphql";
import { ParameterFields, parameterValues, type RawValue, rawValues } from "./parameterFields";

export type AttributedEntity = {
  id: string;
  name: string;
  attributes: unknown;
  withheldAttributes: readonly string[];
  kind: { attributes: readonly ParameterFragment[] };
};

/** Set an entity's values of what its kind declares; a blanked one is removed. Blinded ones are not offered. */
export const EditEntityAttributesForm = ({ entity }: { entity: AttributedEntity }) => {
  const specs = entity.kind.attributes.filter((spec) => !entity.withheldAttributes.includes(spec.key));
  const [update] = useUpdateEntityMutation({ refetchQueries: ["GetEntity", "GetKindEntities"] });
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't save the attributes" });
  const form = useForm<{ values: RawValue[] }>({ defaultValues: { values: rawValues(specs, entity.attributes) } });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(({ values }) => {
          const set = parameterValues(specs, values);
          // Merged on the server: send every offered key, null for the blanked ones.
          const attributes = Object.fromEntries(specs.map((spec) => [spec.key, set[spec.key] ?? null]));
          return submit({ variables: { input: { id: entity.id, attributes } } });
        })}
      >
        <DialogHeader>
          <DialogTitle>Attributes of {entity.name}</DialogTitle>
          <DialogDescription>What its kind records. Every save is kept in its history.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid grid-cols-2 gap-3">
          <ParameterFields name="values" specs={specs} />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
