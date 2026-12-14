import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import { reportErrorAs } from "@/core/notify";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useDebounce } from "@uidotdev/usehooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { KindCategory, type ListEntityKindFragment, useCreateEntityMutation, useEntityOptionsLazyQuery, useGetEntityKindQuery, useGetEntityKindsQuery } from "../../api/graphql";
import { ParameterFields, parameterValues, type RawValue } from "./parameterFields";
import { CATEGORY_HINT, CATEGORY_LABEL } from "../../components/entity/categories";
import { CATEGORY_ICON } from "../../components/knowledge/icons";
import { kindIcon, KindTile } from "../../components/entity/kindIcons";
import { useKindPicker } from "../../components/entity/pickers";

type Values = { name: string; partOf?: string; reference: string; values: RawValue[] };

/** What a kind typed new here can be; a reagent is made in its own dialog. */
const NEW_CATEGORIES = [KindCategory.Specimen, KindCategory.Structure];

const TILE = "flex flex-col items-center gap-1.5 rounded-lg border border-border/60 p-3 text-center text-sm hover:bg-muted/40";

/**
 * Which kind of thing: each kind by its symbol, narrowed by typing; a name no kind has can be made one, of a category picked.
 * With `category`, only kinds of it, and a new one is made as it.
 */
const KindChoices = ({ onPick, category: only }: { onPick: (kind: ListEntityKindFragment) => void; category?: KindCategory }) => {
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 250);
  const { data, previousData, error } = useGetEntityKindsQuery({
    variables: {
      filters: search || only ? { search: search || undefined, category: only ? [only] : undefined } : undefined,
      pagination: { limit: 11 },
    },
    fetchPolicy: "cache-and-network",
  });
  const kinds = (data ?? previousData)?.entityKinds ?? [];
  const { create } = useKindPicker(KindCategory.Specimen);
  const known = kinds.some((kind) => kind.label.toLowerCase() === search.toLowerCase());
  const make = (category: KindCategory) =>
    create(search, category)
      .then((id) => onPick({ __typename: "EntityKind", id, key: search, label: search, description: null, category, tags: [] }))
      .catch(reportErrorAs("Couldn't make the kind"));
  return (
    <div className="grid gap-3">
      <Input autoFocus value={text} onChange={(event) => setText(event.target.value)} placeholder="Mouse, slice, cell…" aria-label="Search kinds" />
      {error && <ErrorNote error={error} title="Couldn't load the kinds" />}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {kinds.map((kind) => {
          const Icon = kindIcon(kind);
          return (
            <button key={kind.id} type="button" className={TILE} onClick={() => onPick(kind)} title={CATEGORY_LABEL[kind.category]}>
              <Icon className="size-6 text-muted-foreground" />
              <span className="line-clamp-2 font-medium">{kind.label}</span>
            </button>
          );
        })}
        {search &&
          !known &&
          (only ? [only] : NEW_CATEGORIES).map((category) => {
            const Icon = CATEGORY_ICON[category];
            return (
              <button key={category} type="button" className={`${TILE} border-dashed text-muted-foreground hover:text-foreground`} onClick={() => void make(category)} title={CATEGORY_HINT[category]}>
                <Icon className="size-6" />
                <span className="line-clamp-2">
                  New {CATEGORY_LABEL[category].toLowerCase()} “{search}”
                </span>
              </button>
            );
          })}
      </div>
      {data && kinds.length === 0 && !search && <p className="text-sm text-muted-foreground">No kinds yet: type one (Mouse, Slice) to make it.</p>}
    </div>
  );
};

/** What the dialog answers with when it is awaited (`awaitDialog`): the thing made. */
export type CreatedEntity = { id: string; name: string };

/**
 * A new thing, in two looks at most: which kind (by its symbol), then its
 * name. `kind` and `partOf` prefill from where it was asked for, and then the
 * kind is not asked again; `category` narrows the kinds offered (a structure
 * added to a specimen from the annotate tools). Awaited, it answers with what it made:
 * a shape's card marks the shape with it.
 */
export const CreateEntityForm = ({
  kind,
  partOf,
  category,
  onResolve,
}: {
  kind?: string;
  partOf?: string;
  category?: KindCategory;
  onResolve?: (entity: CreatedEntity) => void;
}) => {
  const [create] = useCreateEntityMutation({ refetchQueries: ["GetEntities", "GetEntity", "GetKindEntities", "MarkingOptions", "MarkableFeatures"] });
  const submit = useGraphQLDialog(create, {
    errorTitle: "Couldn't make the entity",
    onSuccess: (data) => data?.createEntity && onResolve?.({ id: data.createEntity.id, name: data.createEntity.name }),
  });
  const [searchEntities] = useEntityOptionsLazyQuery();
  const [picked, setPicked] = useState<ListEntityKindFragment | null>(null);
  // Asked for with a kind: its name and symbol are looked up.
  const preset = useGetEntityKindsQuery({ variables: { filters: { ids: [kind ?? ""] } }, skip: !kind || !!picked });
  const chosen = picked ?? (kind ? preset.data?.entityKinds[0] : undefined);
  const form = useForm<Values>({ defaultValues: { name: "", partOf, reference: "", values: [] } });
  // What its kind asks each one to record: genotype, sex, date of birth.
  const declared = useGetEntityKindQuery({ variables: { id: chosen?.id ?? kind ?? "" }, skip: !chosen && !kind });
  const specs = declared.data?.entityKind.attributes ?? [];
  const choosing = !chosen && !kind;

  return (
    <Form {...form}>
      <DialogForm
        onSubmit={form.handleSubmit((values) => {
          const id = chosen?.id ?? kind;
          if (!id) return;
          const attributes = parameterValues(specs, values.values);
          return submit({
            variables: {
              input: {
                name: values.name,
                kind: id,
                partOf: values.partOf || undefined,
                reference: values.reference || undefined,
                attributes: Object.keys(attributes).length ? attributes : undefined,
              },
            },
          });
        })}
      >
        <DialogHeader>
          <DialogTitle>{chosen ? `New ${chosen.label}` : "New entity"}</DialogTitle>
          <DialogDescription>{choosing ? "One thing in the world. What kind of thing is it?" : "One thing in the world: give it the name you call it by."}</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          {choosing ? (
            <KindChoices onPick={setPicked} category={category} />
          ) : (
            <>
              {chosen && (
                <div className="flex items-center gap-3">
                  <KindTile kind={chosen} size="lg" />
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium">{chosen.label}</span>
                    <span className="text-xs text-muted-foreground">{CATEGORY_LABEL[chosen.category]}</span>
                  </div>
                  <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => setPicked(null)} hidden={!picked}>
                    Change
                  </Button>
                </div>
              )}
              <StringField name="name" label="Name" placeholder={chosen ? `${chosen.label} 7` : "Mouse 7"} />
              {specs.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  <ParameterFields name="values" specs={specs} />
                </div>
              )}
              <GraphQLSearchField name="partOf" label="Part of" description="The one thing it is part of, if any: the animal a slice was cut from." searchQuery={searchEntities} />
              <StringField name="reference" label="Tag or outside id" description="An ear tag, a barcode. Naming one twice returns the same entity." />
            </>
          )}
        </DialogBody>
        {!choosing && (
          <DialogFooter>
            <Button type="submit">Create</Button>
          </DialogFooter>
        )}
      </DialogForm>
    </Form>
  );
};
