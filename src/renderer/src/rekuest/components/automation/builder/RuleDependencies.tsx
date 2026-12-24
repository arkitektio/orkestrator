import { useDependencyTree } from "@arkitektio/bsx/ports/dependencies/useDependencyTree";
import type { ResolvedDependencyInput } from "@arkitektio/bsx/ports/dependencies/tree";
import type { UseFormReturn } from "react-hook-form";
import { Form } from "@/core/ui/form";
import type { AutomationPinOptionsQuery } from "@/rekuest/api/graphql";
import { DependencyPicker } from "@/rekuest/forms/assign/DependencyPicker";

export type PinnedImplementation = AutomationPinOptionsQuery["implementations"][number];

/** Beside the builder's port form, which would drop it. */
export type RuleDependenciesForm = UseFormReturn<{ dependencies: ResolvedDependencyInput[] }>;

/** "Runs with", as in the assign form, but chosen once for every run of the rule. */
export const RuleDependencies = ({
  implementation,
  form,
}: {
  implementation: PinnedImplementation;
  form: RuleDependenciesForm;
}) => {
  const tree = useDependencyTree(implementation, form.control);
  return (
    <Form {...form}>
      <DependencyPicker dependencies={implementation.dependencies} tree={tree.nodes} />
    </Form>
  );
};
