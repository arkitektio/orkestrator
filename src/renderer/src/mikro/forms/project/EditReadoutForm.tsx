import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { type KindMeasuresFragment, type ProjectReadoutsQuery, useProjectReadoutsQuery, useSetProjectReadoutMutation } from "../../api/graphql";
import { type FeatureChoice, MeasureRows } from "../../components/entity/MeasureRows";
import { defaultsMissing, filledRows, inputOf, type MeasureRow, rowOf } from "../../components/entity/readouts";

type Values = { slot: string; measures: MeasureRow[] };
type Project = NonNullable<ProjectReadoutsQuery["project"]>;

const FIRST = "__first__";

/** The kinds a slot's rows are (every member's, with no layout), each once. */
const kindsOf = (project: Project, slot: string): KindMeasuresFragment[] => {
  const members =
    project.layout.length === 0
      ? project.entities
      : (project.layout.find((s) => s.key === slot) ?? project.layout[0]).members;
  const byId = new Map(members.map((member) => [member.kind.id, member.kind]));
  return [...byId.values()];
};

const Editor = ({ project }: { project: Project }) => {
  const [setReadout] = useSetProjectReadoutMutation({ refetchQueries: ["ProjectReadouts", "ReadoutTable"] });
  // The input is built inside the submit, so a range that is no number is reported in the dialog.
  const { submit } = useDialogSubmit(
    (values: Values) =>
      setReadout({
        variables: {
          input: {
            project: project.id,
            slot: values.slot === FIRST ? undefined : values.slot,
            measures: filledRows(values.measures).map(inputOf),
          },
        },
      }),
    { errorTitle: "Couldn't set the readout" },
  );
  const current = project.readout;
  const firstSlot = project.layout[0]?.key ?? FIRST;
  const startSlot = current?.slot ?? firstSlot;
  const form = useForm<Values>({
    defaultValues: {
      slot: startSlot,
      measures: current ? current.measures.map(rowOf) : defaultsMissing([], kindsOf(project, startSlot)),
    },
  });
  const [slot, measures] = useWatch({ control: form.control, name: ["slot", "measures"] });
  const kinds = useMemo(() => kindsOf(project, slot), [project, slot]);
  const features = useMemo(() => {
    const seen = new Map<string, FeatureChoice>();
    for (const kind of kinds) for (const feature of kind.features) if (!seen.has(feature.key)) seen.set(feature.key, feature);
    if (seen.size === 0) seen.set("general", { key: "general", general: true });
    return [...seen.values()];
  }, [kinds]);
  const attributes = useMemo(() => [...new Set(kinds.flatMap((kind) => kind.attributes.map((a) => a.key)))], [kinds]);
  const missing = defaultsMissing(measures, kinds);

  return (
    <Form {...form}>
      <DialogForm
        onSubmit={form.handleSubmit(submit)}
      >
        <DialogHeader>
          <DialogTitle>Readout of {project.name}</DialogTitle>
          <DialogDescription>
            What each member is read by: one column per measure, worked out from what is recorded whenever it is read. Saving makes a new
            version{current ? ` (now v${current.version})` : ""}; the old ones stay, and an export names the one it read.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          {project.layout.length > 1 && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">One row per</span>
              <Controller
                control={form.control}
                name="slot"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="h-8 w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {project.layout.map((s) => (
                        <SelectItem key={s.key} value={s.key}>
                          {s.label || s.key}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          )}
          {missing.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {kinds.map((kind) => kind.label).join(", ")} {kinds.length === 1 ? "suggests" : "suggest"}{" "}
              {missing.map((row) => row.label || row.key).join(", ")}.
              <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => form.setValue("measures", [...measures, ...missing])}>
                Add {missing.length === 1 ? "it" : "them"}
              </Button>
            </div>
          )}
          <MeasureRows features={features} attributes={attributes} />
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save as new version</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/** The project owner's editor of its readout: its rows and measures, prefilled from its kinds' defaults. */
export const EditReadoutForm = ({ project }: { project: string }) => {
  const { data, error } = useProjectReadoutsQuery({ variables: { id: project }, fetchPolicy: "network-only" });
  if (!data) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Readout</DialogTitle>
          <DialogDescription>{error ? "" : "Loading…"}</DialogDescription>
        </DialogHeader>
        <ErrorNote error={error} title="Couldn't load the readout" />
      </>
    );
  }
  return <Editor project={data.project} />;
};
