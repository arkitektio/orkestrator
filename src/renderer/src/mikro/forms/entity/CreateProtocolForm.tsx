import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { ChoicesField } from "@/core/forms/ChoicesField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { Plus, X } from "lucide-react";
import type { PlateEditor } from "platejs/react";
import { useEffect, useRef } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import {
  type DetailProtocolFragment,
  KindCategory,
  RoleDirection,
  useCreateProtocolMutation,
  useGetProtocolQuery,
  useUpdateProtocolMutation,
} from "../../api/graphql";
import { CATEGORY_LABEL } from "../../components/entity/categories";
import { documentOf, documentToSend, ProcedureEditor } from "../../components/entity/ProtocolDocument";
import { type DeclarationRow, declarationRows, declarationsOf, ParameterDeclarations } from "./ParameterDeclarations";

type RoleRow = {
  key: string;
  direction: RoleDirection;
  kinds: string;
  category: KindCategory | "ANY";
  min: string;
  max: string;
  parameters: DeclarationRow[];
};
type Values = { name: string; change: string; roles: RoleRow[]; parameters: DeclarationRow[] };

const DIRECTIONS = [
  { label: "in (it exists already)", value: RoleDirection.In },
  { label: "out (the event makes it)", value: RoleDirection.Out },
];
/** A role may admit a whole category besides the kinds it lists: any reagent, any subject. */
const CATEGORIES = [
  { label: "only the kinds listed", value: "ANY" },
  ...Object.values(KindCategory)
    .filter((category) => category !== KindCategory.Region)
    .map((category) => ({ label: `or any ${CATEGORY_LABEL[category].toLowerCase()}`, value: category })),
];
const valuesOf = (protocol?: DetailProtocolFragment | null): Values => ({
  name: protocol?.name ?? "",
  change: "",
  roles: (
    protocol?.roles.filter((role) => !role.implicit) ?? [
      { key: "subject", direction: RoleDirection.In, kinds: [], categories: [], min: 1, max: null, parameters: [] },
    ]
  ).map((role) => ({
    key: role.key,
    direction: role.direction,
    kinds: role.kinds.join(", "),
    category: role.categories[0] ?? "ANY",
    min: String(role.min),
    max: role.max == null ? "" : String(role.max),
    parameters: declarationRows(role.parameters),
  })),
  parameters: declarationRows(protocol?.parameters),
});

const rolesOf = (rows: RoleRow[]) =>
  rows
    .filter((row) => row.key.trim())
    .map((row) => ({
      key: row.key.trim(),
      direction: row.direction,
      kinds: row.kinds.split(",").map((kind) => kind.trim()).filter(Boolean),
      categories: row.category === "ANY" ? [] : [row.category],
      min: Number(row.min || 0),
      max: row.max === "" ? undefined : Number(row.max),
      parameters: declarationsOf(row.parameters),
    }));

/**
 * A procedure: its written steps, who takes part (roles), what is noted each time (parameters).
 * With `protocol`, an edit: the save is its next version; recorded events keep the one they followed.
 */
export const CreateProtocolForm = ({ protocol }: { protocol?: string }) => {
  const { data } = useGetProtocolQuery({ variables: { id: protocol ?? "" }, skip: !protocol });
  const form = useForm<Values>({ defaultValues: valuesOf() });
  const editorRef = useRef<PlateEditor | null>(null);
  const roles = useFieldArray({ control: form.control, name: "roles" });
  useEffect(() => {
    if (data?.protocol) form.reset(valuesOf(data.protocol));
  }, [data, form]);

  const [create] = useCreateProtocolMutation({ refetchQueries: ["GetProtocols"] });
  const [update] = useUpdateProtocolMutation({ refetchQueries: ["GetProtocols", "GetProtocol"] });
  const { submit, submitting } = useDialogSubmit(
    async (values: Values): Promise<unknown> => {
      const fields = {
        name: values.name,
        document: documentToSend(editorRef.current) ?? undefined,
        roles: rolesOf(values.roles),
        parameters: declarationsOf(values.parameters),
      };
      return protocol
        ? update({ variables: { input: { id: protocol, ...fields, document: fields.document ?? [], change: values.change || undefined } } })
        : create({ variables: { input: fields } });
    },
    { errorTitle: "Couldn't save the protocol" },
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{protocol ? "Edit protocol" : "New protocol"}</DialogTitle>
          <DialogDescription>
            {protocol
              ? "Saving makes its next version. Events already recorded keep the version they followed."
              : "A procedure done to things: an injection, a fixation, a slicing."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-5">
          <StringField name="name" label="Name" placeholder="AAV injection" />
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Steps</span>
            {/* Mounted once the protocol is loaded: the editor reads its value only at start. */}
            {(!protocol || data) && <ProcedureEditor key={data?.protocol.id ?? "new"} initial={documentOf(data?.protocol)} editorRef={editorRef} />}
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Roles</legend>
            {roles.fields.map((field, index) => (
              <div key={field.id} className="grid gap-2 rounded-md border p-2">
                <div className="grid grid-cols-[1fr_9rem_1fr_10rem_4rem_4rem_auto] items-end gap-2">
                  <StringField name={`roles.${index}.key`} label="Role" placeholder="subject" />
                  <ChoicesField name={`roles.${index}.direction`} label="Direction" options={DIRECTIONS} />
                  <StringField name={`roles.${index}.kinds`} label="Kinds" placeholder="Animal, Slice" />
                  <ChoicesField name={`roles.${index}.category`} label="Admits" options={CATEGORIES} />
                  <StringField name={`roles.${index}.min`} label="Min" />
                  <StringField name={`roles.${index}.max`} label="Max" placeholder="any" />
                  <Button type="button" variant="ghost" size="icon" onClick={() => roles.remove(index)} aria-label="Remove">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <ParameterDeclarations name={`roles.${index}.parameters`} title="Noted for each participant in this role" />
              </div>
            ))}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => roles.append({ key: "", direction: RoleDirection.In, kinds: "", category: "ANY", min: "0", max: "", parameters: [] })}
              >
                <Plus className="mr-1 h-3 w-3" /> Role
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  roles.append({ key: "reagent", direction: RoleDirection.In, kinds: "", category: KindCategory.Reagent, min: "0", max: "", parameters: [] })
                }
              >
                <Plus className="mr-1 h-3 w-3" /> Reagent
              </Button>
            </div>
          </fieldset>
          <ParameterDeclarations name="parameters" title="Parameters of each event" />
          {protocol && <StringField name="change" label="What changed" description="Kept with the version. Optional, at most 100 characters." />}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Save
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
