import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useForm } from "react-hook-form";
import { BehaviourType, type ParameterFragment, useUpdateEntityMutation } from "../../api/graphql";
import { hasBehaviour } from "../../components/entity/behaviours";
import { KindListField } from "../../components/entity/ReagentFields";
import { ParameterFields, parameterValues, type RawValue, rawValues } from "./parameterFields";

export type AttributedEntity = {
  id: string;
  name: string;
  attributes: unknown;
  withheldAttributes: readonly string[];
  /** Fields its kind's behaviours give it: an expiry (EXPIRES), kinds of its own (CARRIES). */
  expiresOn?: string | null;
  carries?: readonly { id: string; label: string }[];
  kind: { attributes: readonly ParameterFragment[]; behaviours?: readonly { type: BehaviourType }[] };
};

/** Whether the kind gives its entities anything to set: declared attributes, an expiry, kinds of their own. */
export const hasEntityFields = (kind: AttributedEntity["kind"]) =>
  kind.attributes.length > 0 || hasBehaviour({ behaviours: kind.behaviours ?? [] }, BehaviourType.Expires) || hasBehaviour({ behaviours: kind.behaviours ?? [] }, BehaviourType.Carries);

type Values = { values: RawValue[]; expiresOn: string; carries: string[] };

/**
 * Set an entity's values of what its kind declares; a blanked one is removed.
 * Blinded ones are not offered. A kind that EXPIRES adds its expiry date, one
 * that CARRIES the kinds it bears of its own.
 */
export const EditEntityAttributesForm = ({ entity }: { entity: AttributedEntity }) => {
  const specs = entity.kind.attributes.filter((spec) => !entity.withheldAttributes.includes(spec.key));
  const behaviours = { behaviours: entity.kind.behaviours ?? [] };
  const expires = hasBehaviour(behaviours, BehaviourType.Expires);
  const carries = hasBehaviour(behaviours, BehaviourType.Carries);
  const [update] = useUpdateEntityMutation({ refetchQueries: ["GetEntity", "GetKindEntities", "GetExpiringEntities", "ChannelLabelling"] });
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't save the attributes" });
  const form = useForm<Values>({
    defaultValues: {
      values: rawValues(specs, entity.attributes),
      expiresOn: entity.expiresOn ?? "",
      carries: (entity.carries ?? []).map((kind) => kind.id),
    },
  });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(({ values, expiresOn, carries: carried }) => {
          const set = parameterValues(specs, values);
          // Merged on the server: send every offered key, null for the blanked ones.
          const attributes = Object.fromEntries(specs.map((spec) => [spec.key, set[spec.key] ?? null]));
          return submit({
            variables: {
              input: {
                id: entity.id,
                ...(specs.length > 0 ? { attributes } : {}),
                ...(expires ? { expiresOn: expiresOn.trim() || null } : {}),
                ...(carries ? { carries: carried } : {}),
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
          {expires && <StringField name="expiresOn" label="Expires on" placeholder="2027-01-15" description="Blank: no date. Within thirty days it shows on the home page." />}
          {carries && (
            <div className="col-span-2">
              <KindListField name="carries" label="Carries of its own" description="A reporter, an insert: channels of anything taken from it show these." />
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
