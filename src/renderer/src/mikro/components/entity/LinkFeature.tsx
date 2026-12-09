import { useHasRoles } from "@/core/connection/roles";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { Button } from "@/core/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { useMikro } from "@/mikro/api/funcs";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useDebounce } from "@uidotdev/usehooks";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  useAddKindFeatureMutation,
  useAnnotationShapeKindQuery,
  useCreateEntityMutation,
  useCreateInstanceMentionMutation,
  useFeatureOptionsLazyQuery,
  useKindFeaturesQuery,
} from "../../api/graphql";
import { CURATOR_ROLES, featureKeyOf, GENERAL_FEATURE, linkableOf, type Place, placeOf } from "./features";
import { FeatureField } from "./FeatureField";
import { instanceVerbOf, type MentionTarget, resolveSource } from "./mentionTargets";
import { useEntityPicker, useKindPicker } from "./pickers";

type Link = (entity: string, feature: string) => Promise<unknown>;
type Option = { value: string; label: string; description?: string | null; entity: string; feature: string };
type Mode = { at: "search" } | { at: "thing"; typed: string } | { at: "feature"; typed: string };

/**
 * Link this data (or shape) to a feature of a thing, in place: one search, `soma of Neuron 7`,
 * best first (linked here, linked lately, made around the acquisition); picking one links it.
 * What matches nothing can be a new thing (anyone) or a new feature (curators), made right here.
 */
export const LinkFeature = ({ target, onLinked }: { target: MentionTarget; onLinked?: () => void }) => {
  const client = useMikro();
  const verb = instanceVerbOf(target);
  const curator = useHasRoles(CURATOR_ROLES);
  const { data: shape } = useAnnotationShapeKindQuery({ variables: { id: target.id }, skip: target.kind !== "annotation" });
  const place = placeOf(target, shape?.annotation.kind);
  const [mode, setMode] = useState<Mode>({ at: "search" });
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });

  const link: Link = async (entity, feature) => {
    const source = await resolveSource(client, target);
    await mention({ variables: { input: { verb, entity, source, feature } } });
    setMode({ at: "search" });
    onLinked?.();
  };

  if (mode.at === "thing") return <NewThing typed={mode.typed} target={target} link={link} onCancel={() => setMode({ at: "search" })} />;
  if (mode.at === "feature") return <NewFeature typed={mode.typed} place={place} link={link} onCancel={() => setMode({ at: "search" })} />;
  return (
    <FeatureSearch
      place={place}
      id={target.id}
      link={link}
      onNewThing={(typed) => setMode({ at: "thing", typed })}
      onNewFeature={curator ? (typed) => setMode({ at: "feature", typed }) : undefined}
    />
  );
};

/** The search itself, open in place: the best few while empty, every match while typing. */
const FeatureSearch = ({
  place,
  id,
  link,
  onNewThing,
  onNewFeature,
}: {
  place: Place;
  id: string;
  link: Link;
  onNewThing: (typed: string) => void;
  onNewFeature?: (typed: string) => void;
}) => {
  const [typed, setTyped] = useState("");
  const [focused, setFocused] = useState(false);
  const query = useDebounce(typed, 200);
  const [options, setOptions] = useState<Option[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [search, { loading }] = useFeatureOptionsLazyQuery({ fetchPolicy: "network-only" });
  const open = focused || typed.length > 0;
  const name = typed.trim();

  useEffect(() => {
    if (!open) return;
    let current = true;
    search({ variables: { identifier: place.identifier, id, search: query || undefined } })
      .then(({ data, error }) => {
        if (!current) return;
        if (error) throw error;
        setOptions(data?.options ?? []);
      })
      .catch((e) => current && setError(e));
    return () => {
      current = false;
    };
  }, [open, query, place.identifier, id, search]);

  const pick = (option: Option) => {
    setLinking(option.value);
    setError(null);
    link(option.entity, option.feature)
      .then(() => {
        setTyped("");
        setFocused(false);
      })
      .catch(setError)
      .finally(() => setLinking(null));
  };

  return (
    <div className="grid gap-1">
      <Command shouldFilter={false} className="h-auto rounded-md border">
        <CommandInput
          placeholder="Link a feature: soma, Neuron 7…"
          value={typed}
          onValueChange={setTyped}
          onFocus={() => setFocused(true)}
          // Let a click on a row land before the list folds away.
          onBlur={() => setTimeout(() => setFocused(false), 150)}
        />
        {open && (
          <CommandList className="max-h-72">
            {!loading && <CommandEmpty>No feature fits{onNewFeature ? "" : ". A curator adds new ones on the kind's page"}.</CommandEmpty>}
            <CommandGroup>
              {options.map((option) => (
                <CommandItem key={option.value} value={option.value} disabled={linking !== null} onSelect={() => pick(option)}>
                  <span className="grid min-w-0">
                    <span className="truncate">{option.label}</span>
                    {option.description && <span className="truncate text-xs text-muted-foreground">{option.description}</span>}
                  </span>
                  {linking === option.value && <span className="ml-auto text-xs text-muted-foreground">linking…</span>}
                </CommandItem>
              ))}
            </CommandGroup>
            {name.length > 1 && (
              <CommandGroup>
                <CommandItem value={`thing:${name}`} onSelect={() => onNewThing(name)}>
                  <Plus className="mr-2 h-4 w-4" /> New thing “{name}”
                </CommandItem>
                {onNewFeature && (
                  <CommandItem value={`feature:${name}`} onSelect={() => onNewFeature(name)}>
                    <Plus className="mr-2 h-4 w-4" /> New feature “{name}”
                  </CommandItem>
                )}
              </CommandGroup>
            )}
          </CommandList>
        )}
      </Command>
      <ErrorNote error={error} />
    </div>
  );
};

/** A new thing, named as typed: its kind, and which of its features this is. */
const NewThing = ({ typed, target, link, onCancel }: { typed: string; target: MentionTarget; link: Link; onCancel: () => void }) => {
  const form = useForm<{ name: string; kind?: string; feature: string }>({ defaultValues: { name: typed, feature: GENERAL_FEATURE } });
  const kind = useWatch({ control: form.control, name: "kind" });
  const kinds = useKindPicker();
  const { data: picked } = useKindFeaturesQuery({ variables: { id: kind ?? "" }, skip: !kind });
  const [createEntity] = useCreateEntityMutation({ refetchQueries: ["GetEntities"] });
  const [error, setError] = useState<unknown>(null);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (!values.name.trim()) throw new Error("Name the new thing");
      if (!values.kind) throw new Error(`What kind of thing is ${values.name}?`);
      const { data } = await createEntity({ variables: { input: { name: values.name.trim(), kind: values.kind } } });
      if (!data) throw new Error(`${values.name} wasn't made`);
      await link(data.createEntity.id, values.feature || GENERAL_FEATURE);
    } catch (e) {
      setError(e);
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={submit} className="grid gap-3 rounded-md border p-3">
        <span className="text-sm font-medium">New thing</span>
        <StringField name="name" label="Name" />
        <CreateableSearchField name="kind" label="Kind" placeholder="Pick a kind" search={kinds.search} create={kinds.create} />
        {kind && <FeatureField kind={picked?.entityKind} target={target} />}
        <ErrorNote error={error} />
        <Actions submitting={form.formState.isSubmitting} label="Make and link" onCancel={onCancel} />
      </form>
    </Form>
  );
};

/** A curator's new feature, made from here: of a kind, taking this kind of place, and linked to one thing of that kind. */
const NewFeature = ({ typed, place, link, onCancel }: { typed: string; place: Place; link: Link; onCancel: () => void }) => {
  const form = useForm<{ name: string; kind?: string; description: string; entity?: string }>({ defaultValues: { name: typed, description: "" } });
  const kind = useWatch({ control: form.control, name: "kind" });
  const kinds = useKindPicker();
  const entities = useEntityPicker(kind);
  const [addFeature] = useAddKindFeatureMutation({ refetchQueries: ["GetEntityKind", "EntityKindFeatures"] });
  const [error, setError] = useState<unknown>(null);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (!values.kind) throw new Error("A feature of which kind?");
      if (!values.entity) throw new Error("Of which thing is this one?");
      const made = featureKeyOf(values.name);
      if (!made) throw new Error(`Name the feature with letters: ${JSON.stringify(values.name)}`);
      await addFeature({
        variables: {
          input: {
            kind: values.kind,
            feature: { key: made.key, label: made.label, description: values.description || null, linkables: [linkableOf(place)] },
          },
        },
      });
      await link(values.entity, made.key);
    } catch (e) {
      setError(e);
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={submit} className="grid gap-3 rounded-md border p-3">
        <span className="text-sm font-medium">New feature</span>
        <StringField name="name" label="Name" description="`ais.start` puts it under `ais`." />
        <CreateableSearchField name="kind" label="Of every" placeholder="Pick a kind" search={kinds.search} create={kinds.create} />
        <StringField name="description" label="What it is" description="Optional: shown to whoever links to it." />
        {kind && (
          <CreateableSearchField
            name="entity"
            label="This one is of"
            placeholder="Pick a thing"
            description="Type a new name to make it, of the kind above."
            search={entities.search}
            create={entities.create}
          />
        )}
        <ErrorNote error={error} />
        <Actions submitting={form.formState.isSubmitting} label="Make and link" onCancel={onCancel} />
      </form>
    </Form>
  );
};

const Actions = ({ submitting, label, onCancel }: { submitting: boolean; label: string; onCancel: () => void }) => (
  <div className="flex justify-end gap-2">
    <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
      Cancel
    </Button>
    <Button type="submit" size="sm" disabled={submitting}>
      {label}
    </Button>
  </div>
);
