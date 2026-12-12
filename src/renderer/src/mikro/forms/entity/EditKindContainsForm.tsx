import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { GraphQLListSearchField } from "@/core/forms/GraphQLListSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useForm, useWatch } from "react-hook-form";
import {
  type DetailEntityKindFragment,
  KindCategory,
  RuleMode,
  useCategoryKindOptionsLazyQuery,
  useSetKindContainsMutation,
} from "../../api/graphql";

type Values = { contains: string[]; mode: RuleMode };

const STRUCTURES = { category: [KindCategory.Structure] };

const MODES: { value: RuleMode; label: string; hint: string }[] = [
  { value: RuleMode.Suggestion, label: "Offered first", hint: "Their features come first; anything else may still be marked." },
  { value: RuleMode.Rule, label: "Only these", hint: "Nothing else may be part of its things." },
];

/**
 * A curator's list of the structure kinds a kind's things may hold. Listing
 * one that holds others (a hippocampus) brings what it holds along.
 */
export const EditKindContainsForm = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [setContains] = useSetKindContainsMutation({ refetchQueries: ["GetEntityKind", "MarkableFeatures"] });
  const submit = useGraphQLDialog(setContains, { errorTitle: "Couldn't change what it contains" });
  const [searchKinds] = useCategoryKindOptionsLazyQuery();
  const form = useForm<Values>({
    defaultValues: { contains: kind.contains.map((contained) => contained.id), mode: kind.containsMode },
  });
  const mode = useWatch({ control: form.control, name: "mode" });

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit({ variables: { input: { kind: kind.id, contains: values.contains, mode: values.mode } } }))}>
        <DialogHeader>
          <DialogTitle>What a {kind.label} contains</DialogTitle>
          <DialogDescription>
            The structures its things may hold. Wherever one is imaged, their features are offered for the shapes drawn there.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <GraphQLListSearchField
            name="contains"
            label="Structures"
            description="One that holds others (a hippocampus) brings what it holds."
            searchQuery={searchKinds}
            additionalVariables={STRUCTURES}
          />
          <div className="grid gap-1.5">
            <div className="flex flex-wrap gap-1">
              {MODES.map((option) => (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={mode === option.value ? "default" : "outline"}
                  className="h-7 px-2 text-xs"
                  aria-pressed={mode === option.value}
                  onClick={() => form.setValue("mode", option.value, { shouldDirty: true })}
                >
                  {option.label}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{MODES.find((option) => option.value === mode)?.hint}</p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};
