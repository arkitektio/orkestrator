import { withUnit } from "@/core/util/units";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroEntityKind } from "@/core/linkers";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Form } from "@/core/ui/form";
import { PageAction } from "@/core/ui/page-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { ArrowLeft, Check, ChevronRight, Copy, Plus, Shuffle, Sparkles, Undo2, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { BehaviourType, type DetailEntityKindFragment, KindCategory, useGetEntityKindQuery, useUpdateEntityKindMutation } from "../api/graphql";
import { ArchivedColumns } from "../components/entity/ArchivedColumns";
import { COLUMN_TYPE } from "../components/entity/behaviours";
import { ExpiryHint } from "../components/entity/Expiry";
import { KindContainsPanel } from "../components/entity/KindContainsPanel";
import { KindFeaturesPanel } from "../components/entity/KindFeaturesPanel";
import { KindTile } from "../components/entity/kindIcons";
import { reagentLink } from "../components/entity/links";
import { attributeText, keyLabel, keyOf } from "../components/entity/parameterKeys";
import { BEARS_HINT, BINDS_HINT, KindRefField, OfferFields } from "../components/entity/ReagentFields";
import { RelationTypePicker, relationTypeText } from "../components/entity/RelationTypePicker";
import { SymbologyPick } from "../components/entity/SymbologyPick";
import {
  type BehaviourDraft,
  behaviourDraftOf,
  behaviourInputOf,
  blankBehaviour,
  columnFor,
  fakeValue,
  filledColumn,
  fillsColumn,
  type SchemaValues,
} from "../components/entity/schemaDraft";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { NeedsField, ProductField, PromoterField } from "../components/entity/dna/DnaFields";
import { BEHAVIOUR_CHOICES } from "../forms/entity/AddBehaviourForm";
import { type DeclarationRow, declarationRows, declarationsOf, ParameterDeclarations } from "../forms/entity/ParameterDeclarations";
import { MIKRO_HELP } from "../help";

const REFETCH = ["GetEntityKind", "GetEntityKinds", "GetKindEntities", "ChannelLabelling", "EntityRelations", "GetEntity"];

const choiceOf = (type: BehaviourType) => BEHAVIOUR_CHOICES.find((choice) => choice.value === type);
const behaviourLabel = (type: BehaviourType) => choiceOf(type)?.label ?? type.toLowerCase();

const valuesOf = (kind: DetailEntityKindFragment): SchemaValues => ({
  columns: declarationRows(kind.attributes),
  behaviours: kind.behaviours.map(behaviourDraftOf),
});

/** The columns, in the order the table shows them. A column a behaviour fills is shown, not edited, and can still be moved. */
const Columns = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const behaviours = (useWatch<SchemaValues>({ name: "behaviours" }) as BehaviourDraft[] | undefined) ?? [];
  const marks = new Map(behaviours.flatMap((b) => (filledColumn(b) ? [[filledColumn(b)!, b] as const] : [])));
  return (
    <Panel title="Columns" count={kind.attributes.length}>
      <p className="mb-2 text-xs text-muted-foreground">
        What every {kind.label} records, in the order its table shows them: drag a row by its grip, or focus the grip and press ↑ / ↓. One taken away is
        archived, its values kept.
      </p>
      <ParameterDeclarations
        name="columns"
        add="Add column"
        placeholder="genotype"
        columns
        sortable
        empty={`${kind.label} records nothing of its own yet.`}
        locked={(row) => {
          const behaviour = marks.get(keyOf(row.key));
          return behaviour && `Behaviour column (${behaviourLabel(behaviour.type)}): can't be changed on its own`;
        }}
      />
    </Panel>
  );
};

/** For a behaviour different for each one: the column it fills, of its sort, or a new one. */
const ColumnPick = ({ index, type }: { index: number; type: keyof typeof COLUMN_TYPE }) => {
  const { getValues, setValue } = useFormContext<SchemaValues>();
  const columns = (useWatch<SchemaValues>({ name: "columns" }) as DeclarationRow[]) ?? [];
  const attribute = useWatch<SchemaValues>({ name: `behaviours.${index}.attribute` }) as string;
  const sort = COLUMN_TYPE[type];
  const fitting = columns.map((c) => keyOf(c.key)).filter((key, i) => key && columns[i].type === sort);
  const NEW = "__new__";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Each one's own, in the column</span>
      <Select
        value={attribute ? keyOf(attribute) : undefined}
        onValueChange={(next) => {
          if (next !== NEW) return setValue(`behaviours.${index}.attribute`, next, { shouldDirty: true });
          const taken = new Set(getValues("behaviours").flatMap((b, j) => (j !== index && filledColumn(b) ? [filledColumn(b)!] : [])));
          // A fresh one, never the one picked now.
          const made = columnFor(type, getValues("columns"), new Set([...taken, ...fitting]));
          setValue("columns", made.columns, { shouldDirty: true });
          setValue(`behaviours.${index}.attribute`, made.key, { shouldDirty: true });
        }}
      >
        <SelectTrigger className="h-8 w-48">
          <SelectValue placeholder="Pick a column" />
        </SelectTrigger>
        <SelectContent>
          {fitting.map((key) => (
            <SelectItem key={key} value={key}>
              {keyLabel(key)}
            </SelectItem>
          ))}
          <SelectItem value={NEW}>New column</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
};

/** How it relates: the relation type, picked from those there are (a new one is made from "Add behaviour…" in the kind's menu). */
const RelationPick = ({ index }: { index: number }) => {
  const { setValue } = useFormContext<SchemaValues>();
  const relation = useWatch<SchemaValues>({ name: `behaviours.${index}.relation` }) as BehaviourDraft["relation"];
  const [picking, setPicking] = useState(!relation);
  if (relation && !picking)
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="font-medium">{relationTypeText(relation)}</span>
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setPicking(true)}>
          Change
        </Button>
      </div>
    );
  return (
    <RelationTypePicker
      value={relation}
      onChange={(next) => {
        setValue(`behaviours.${index}.relation`, next, { shouldDirty: true });
        if (next) setPicking(false);
      }}
      creating={false}
      onCreating={() => undefined}
      allowCreate={false}
    />
  );
};

/** One behaviour's widgets: the same for every one or each its own, then what its type asks for. */
const BehaviourRow = ({ index, kind, onRemove }: { index: number; kind: DetailEntityKindFragment; onRemove: () => void }) => {
  const { getValues, setValue } = useFormContext<SchemaValues>();
  const d = useWatch<SchemaValues>({ name: `behaviours.${index}` }) as BehaviourDraft;
  if (!d) return null;
  const choice = choiceOf(d.type);
  const Icon = choice?.icon ?? Sparkles;
  const field = (name: keyof BehaviourDraft) => `behaviours.${index}.${name}`;
  const setEach = (each: boolean) => {
    setValue(`behaviours.${index}.each`, each, { shouldDirty: true });
    if (!each || !fillsColumn(d.type) || d.attribute) return;
    // Different for each: it needs a column, its default one or a new one.
    const taken = new Set(getValues("behaviours").flatMap((b, j) => (j !== index && filledColumn(b) ? [filledColumn(b)!] : [])));
    const made = columnFor(d.type, getValues("columns"), taken);
    setValue("columns", made.columns, { shouldDirty: true });
    setValue(`behaviours.${index}.attribute`, made.key, { shouldDirty: true });
  };
  const relates = d.type === BehaviourType.Relates;
  // Said once for the kind: where each one is, is its placement; each vendor's offer is its own row;
  // each one's barcode is its tag; all of one DNA encodes the same.
  const kindOnly = d.type === BehaviourType.Storable || d.type === BehaviourType.Orderable || d.type === BehaviourType.Barcoded || d.type === BehaviourType.Encodes;
  return (
    <li className="grid gap-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium">{behaviourLabel(d.type)}</span>
        {choice?.hint && <span className="text-xs text-muted-foreground">{choice.hint}</span>}
        {!kindOnly && (
          <div role="radiogroup" aria-label="For which" className="ml-auto flex gap-1">
            {[
              { each: false, label: `Same for every ${kind.label}`, icon: Copy },
              { each: true, label: "Different for each", icon: Shuffle },
            ].map((option) => (
              <Button
                key={String(option.each)}
                type="button"
                role="radio"
                aria-checked={d.each === option.each}
                variant={d.each === option.each ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setEach(option.each)}
              >
                <option.icon className="mr-1 h-3 w-3" /> {option.label}
              </Button>
            ))}
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={kindOnly ? "ml-auto h-7 w-7" : "h-7 w-7"}
          aria-label={`Take ${behaviourLabel(d.type).toLowerCase()} away`}
          title="Take it away: its column, if it fills one, stays"
          onClick={onRemove}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      {relates && <RelationPick index={index} />}
      {relates && !d.each && (
        <KindRefField
          name={field("target")}
          label={`Every ${kind.label} ${(d.relation?.label ?? "relates to").toLowerCase()}`}
          placeholder="Deep cerebellar nuclei"
          category={KindCategory.Structure}
        />
      )}
      {relates && d.each && <p className="text-xs text-muted-foreground">Each {kind.label} names its own, on its page.</p>}
      {fillsColumn(d.type) && d.each && <ColumnPick index={index} type={d.type} />}
      {!d.each && d.type === BehaviourType.Binds && (
        <KindRefField name={field("target")} label="Binds" placeholder="MAP2, Chicken IgG, DNA…" description={BINDS_HINT} category={KindCategory.Structure} />
      )}
      {!d.each && d.type === BehaviourType.Bears && (
        <KindRefField name={field("target")} label="Carries" placeholder="AF488, Rabbit IgG, biotin…" description={BEARS_HINT} category={KindCategory.Reagent} />
      )}
      {d.type === BehaviourType.Encodes && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <PromoterField name={field("promoter")} />
            <ProductField name={field("target")} />
          </div>
          <NeedsField name={field("needs")} />
        </>
      )}
      {!d.each && d.type === BehaviourType.Fluoresces && (
        <div className="grid gap-3 sm:grid-cols-2">
          <StringField name={field("excitation")} label="Excited at" placeholder="488 nm" />
          <StringField name={field("emission")} label="Fluoresces at" placeholder="519 nm" />
        </div>
      )}
      {!d.each && d.type === BehaviourType.Stains && (
        <div className="grid gap-3 sm:grid-cols-2">
          <StringField name={field("absorbance")} label="Absorbs at" placeholder="540 nm" />
          <StringField name={field("vector")} label="Stain vector (R, G, B)" placeholder="0.65, 0.70, 0.29" description="Its optical density, for colour deconvolution" />
        </div>
      )}
      {!d.each && d.type === BehaviourType.Expires && (
        <StringField name={field("expiresOn")} label="Expires on" placeholder="2027-01-15" description={`The day every ${kind.label} expires.`} />
      )}
      {d.type === BehaviourType.Storable && (
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <FloatField name={field("temperature")} label="Kept at (°C)" placeholder="−20" />
          <StringField name={field("note")} label="How" placeholder="Protected from light" />
        </div>
      )}
      {d.type === BehaviourType.Barcoded && (
        <SymbologyPick label={kind.label} value={d.symbology} onChange={(next) => setValue(`behaviours.${index}.symbology`, next, { shouldDirty: true })} />
      )}
      {d.type === BehaviourType.Orderable && <OfferFields prefix={`behaviours.${index}.`} />}
    </li>
  );
};

/** What the kind does, each with its widgets; one more is added by its type. */
const Behaviours = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const { control } = useFormContext<SchemaValues>();
  const { fields, append, remove } = useFieldArray({ control, name: "behaviours" });
  return (
    <Panel title="Behaviours" count={fields.length}>
      <p className="mb-2 text-xs text-muted-foreground">
        What {kind.label} does. The same for every one is said once, here; different for each fills a column each one has.
      </p>
      {fields.length > 0 && (
        <ul className="mb-3 grid gap-2">
          {fields.map((f, index) => (
            <BehaviourRow key={f.id} index={index} kind={kind} onRemove={() => remove(index)} />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">Add a behaviour:</span>
        {/* An animal does not encode: it carries the DNA that does. */}
        {BEHAVIOUR_CHOICES.filter(({ value }) => value !== BehaviourType.Encodes || kind.category !== KindCategory.Specimen).map((choice) => (
          <Button key={choice.value} type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => append(blankBehaviour(choice.value))}>
            <Plus className="mr-1 h-3 w-3" />
            <choice.icon className="mr-1 h-3 w-3" /> {choice.label}
          </Button>
        ))}
      </div>
    </Panel>
  );
};

const FAKE_PLACES = [
  ["−80 °C Freezer", "Rack 2", "Box 7"],
  ["4 °C Fridge", "Shelf 1"],
  null,
];
const FAKE_SLOTS = ["A3", null, null];

/** The table of the kind's entities as the draft would draw it, with made-up rows. */
const Preview = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const values = useWatch<SchemaValues>() as SchemaValues;
  const columns = useMemo(() => declarationsOf(values.columns ?? []), [values.columns]);
  const behaviours = values.behaviours ?? [];
  const ownDay = behaviours.find((b) => b.type === BehaviourType.Expires && b.each)?.attribute;
  const stored = behaviours.some((b) => b.type === BehaviourType.Storable);
  const rows = [0, 1, 2].map((i) => ({ i, name: `${kind.label} ${i + 1}` }));
  return (
    <Panel title="Preview" flush>
      <p className="px-3 pb-2 text-xs text-muted-foreground">How the {kind.label} table looks with this schema. The rows are made up.</p>
      <RegistryTable
        rows={rows}
        rowKey={(row) => String(row.i)}
        empty=""
        columns={[
          {
            key: "name",
            header: "Name",
            cell: (row) => (
              <div className="flex items-center gap-2">
                <KindTile kind={kind} size="sm" />
                <span className="font-medium">{row.name}</span>
              </div>
            ),
          },
          ...columns.map((spec) => ({
            key: `a:${spec.key}`,
            header: withUnit(spec.label || keyLabel(spec.key), spec.unit),
            cell: (row: (typeof rows)[number]) => {
              const value = fakeValue({ type: spec.type, choices: spec.choices }, row.i);
              const text = attributeText({ type: spec.type, unit: null, choices: spec.choices }, value);
              return spec.key === (ownDay && keyOf(ownDay)) ? (
                <span className="flex flex-col leading-tight">
                  <span>{text}</span>
                  <ExpiryHint on={String(value)} />
                </span>
              ) : (
                text
              );
            },
          })),
          ...(stored
            ? [
                {
                  key: "storedIn",
                  header: "Stored in",
                  cell: (row: (typeof rows)[number]) => {
                    const place = FAKE_PLACES[row.i];
                    if (!place) return <span className="text-xs text-muted-foreground">Not put away</span>;
                    return (
                      <span className="flex flex-wrap items-center gap-1">
                        {place.map((name, index) => (
                          <Fragment key={name}>
                            {index > 0 && <ChevronRight className="size-3 text-muted-foreground" />}
                            {name}
                          </Fragment>
                        ))}
                        {FAKE_SLOTS[row.i] && <Chip className="ml-1 font-mono">{FAKE_SLOTS[row.i]}</Chip>}
                      </span>
                    );
                  },
                },
              ]
            : []),
          { key: "partOf", header: "Part of", cell: () => null },
          { key: "reference", header: "Tag", cell: (row) => <span className="font-mono text-xs">{`${kind.key.slice(0, 3).toUpperCase()}-00${row.i + 1}`}</span> },
          { key: "made", header: "Made", className: "w-28", cell: (row) => <When at={new Date(Date.now() - (row.i + 1) * 86_400_000 * 3).toISOString()} /> },
        ]}
      />
    </Panel>
  );
};

/**
 * A kind's schema, on a page of its own and saved as a whole: its columns in
 * the order its table shows them, what it does (each behaviour with its
 * widgets; one different for each fills a column, which is then locked), a
 * preview of the table with made-up rows, and below, the archived columns and
 * the parts a link can name.
 */
export const EntityKindSchemaPage = asDetailQueryRoute(useGetEntityKindQuery, ({ data }) => {
  const kind = data.entityKind;
  const navigate = useNavigate();
  const home = kind.category === KindCategory.Reagent ? reagentLink(kind.id) : MikroEntityKind.linkBuilder(kind.id);
  const form = useForm<SchemaValues>({ defaultValues: valuesOf(kind) });
  const dirty = form.formState.isDirty;
  // What the server says now, unless there are changes not saved yet.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(valuesOf(kind));
  }, [kind, form]);
  const [update] = useUpdateEntityKindMutation({ refetchQueries: REFETCH });
  const [saving, setSaving] = useState(false);

  const save = form.handleSubmit(async (values) => {
    setSaving(true);
    try {
      const declared = declarationsOf(values.columns);
      const seen = new Set<string>();
      for (const column of declared) {
        if (seen.has(column.key)) throw new Error(`There are two columns called ${keyLabel(column.key)}.`);
        seen.add(column.key);
      }
      const before = valuesOf(kind);
      const behaviours = values.behaviours.map((b) => behaviourInputOf(b, kind.label));
      const columnsChanged = JSON.stringify(declared) !== JSON.stringify(declarationsOf(before.columns));
      const behavioursChanged = JSON.stringify(behaviours) !== JSON.stringify(before.behaviours.map((b) => behaviourInputOf(b, kind.label)));
      if (columnsChanged || behavioursChanged)
        // Given together, mikro sets the columns first and checks what the behaviours fill once both are set.
        await update({
          variables: {
            input: {
              id: kind.id,
              ...(columnsChanged ? { attributes: declared } : {}),
              ...(behavioursChanged ? { behaviours } : {}),
            },
          },
        });
      form.reset(values);
    } catch (error) {
      reportError(error, "Couldn't save the schema");
    } finally {
      setSaving(false);
    }
  });

  return (
    <MikroEntityKind.ModelPage
      object={kind}
      title={`Schema · ${kind.label}`}
      help={MIKRO_HELP.entityKindSchema}
      crumbs={{ [kind.id]: kind.label }}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate(home)}>
            Back to {kind.label}
          </PageAction>
          {dirty && (
            <PageAction alwaysShow size="sm" icon={<Undo2 className="h-4 w-4" />} onClick={() => form.reset(valuesOf(kind))}>
              Discard
            </PageAction>
          )}
          <PageAction alwaysShow size="sm" icon={<Check className="h-4 w-4" />} onClick={() => void save()} disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save schema"}
          </PageAction>
        </>
      }
    >
      <PageBody>
        <ObjectHeader tile={<KindTile kind={kind} size="lg" />} title={`Schema of ${kind.label}`} meta={`What each ${kind.label} records, and what the kind does.`} />
        <Form {...form}>
          <form
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.stopPropagation();
              void save(event);
            }}
          >
            <Columns kind={kind} />
            <Behaviours kind={kind} />
            <Preview kind={kind} />
            <div className="flex justify-end gap-2">
              {dirty && (
                <Button type="button" variant="ghost" onClick={() => form.reset(valuesOf(kind))}>
                  Discard
                </Button>
              )}
              <Button type="submit" disabled={!dirty || saving}>
                {saving ? "Saving…" : "Save schema"}
              </Button>
            </div>
          </form>
        </Form>
        <ArchivedColumns kind={kind} />
        {/* What its things hold: the structures whose features are offered where one is imaged. */}
        <KindContainsPanel kind={kind} />
        <KindFeaturesPanel kind={kind} />
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default EntityKindSchemaPage;
