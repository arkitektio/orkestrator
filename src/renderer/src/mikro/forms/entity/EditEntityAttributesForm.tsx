import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useForm } from "react-hook-form";
import { type BehaviourType, type ParameterFragment, useUpdateEntityMutation } from "../../api/graphql";
import { ParameterFields, parameterValues, type RawValue, rawValues } from "./parameterFields";

export type AttributedEntity = {
  id: string;
  name: string;
  attributes: unknown;
  withheldAttributes: readonly string[];
  /** Read-only: its own day in the column its kind marks, else the day every one of its kind expires. */
  expiresOn?: string | null;
  kind: {
    attributes: readonly ParameterFragment[];
    behaviours?: readonly { type: BehaviourType; attribute?: string | null }[];
  };
};

/** Whether the kind gives its entities anything to set: its columns (a behaviour different for each one marks one). */
export const hasEntityFields = (kind: AttributedEntity["kind"]) => kind.attributes.length > 0;

type Values = { values: RawValue[] };

/**
 * Set an entity's values of what its kind declares; a blanked one is removed.
 * Blinded ones are not offered. What each one of a kind does of its own (its
 * expiry, the kinds it bears, its peaks) is a column like any other.
 */
export const EditEntityAttributesForm = ({ entity }: { entity: AttributedEntity }) => {
  const specs = entity.kind.attributes.filter((spec) => !entity.withheldAttributes.includes(spec.key));
  const [update] = useUpdateEntityMutation({ refetchQueries: ["GetEntity", "GetKindEntities", "GetExpiringEntities", "ChannelLabelling"] });
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't save the attributes" });
  const form = useForm<Values>({ defaultValues: { values: rawValues(specs, entity.attributes) } });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(({ values }) => {
          const set = parameterValues(specs, values);
          // Merged on the server: send every offered key, null for the blanked ones.
          const attributes = Object.fromEntries(specs.map((spec) => [spec.key, set[spec.key] ?? null]));
          return submit({
            variables: {
              input: {
                id: entity.id,
                attributes,
              },
            },
          });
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
