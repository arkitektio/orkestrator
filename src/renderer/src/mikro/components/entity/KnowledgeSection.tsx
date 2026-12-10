import { reportErrorAs } from "@/core/notify";
import {
  MikroArrayDataset,
  MikroEntity,
  MikroEntityKind,
  MikroScalarDataset,
  MikroSparseDataset,
  MikroTableDataset,
} from "@/core/linkers";
import type { Object } from "@/core/types";
import { Button } from "@/core/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/core/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { ErrorNote } from "@/core/ui/error-note";
import { ChevronRight, MoreHorizontal, Unlink, X } from "lucide-react";
import type { ReactNode } from "react";
import {
  type DataSubjectsQuery,
  InstanceVerb,
  LineageNodeKind,
  type ListInstanceMentionFragment,
  useDataSubjectsQuery,
  useDeleteClassMentionMutation,
  useDeleteInstanceMentionMutation,
  useGetInstanceMentionsQuery,
} from "../../api/graphql";
import { anyOf, useClassified } from "./EntitiesSection";
import { AboutEntity } from "./EntityKnowledge";
import { featureTag } from "./features";
import { LinkFeature } from "./LinkFeature";
import { instanceFilterOf, type MentionTarget, targetOf } from "./mentionTargets";

/** Past this many, a data page names the further things it is about instead of unfolding each. */
const UNFOLDED = 3;
/** How far up its lineage a page looks for what its data is about. */
const SUBJECTS_UP = 4;

const LINEAGE_KIND: Record<MentionTarget["kind"], LineageNodeKind> = {
  dataset: LineageNodeKind.Dataset,
  table: LineageNodeKind.TableDataset,
  sparse: LineageNodeKind.SparseDataset,
  scalar: LineageNodeKind.ScalarDataset,
  annotation: LineageNodeKind.Annotation,
};

/** What a mention's change is refetched through, wherever this data shows it. */
const AFTER_UNLINK = ["GetInstanceMentions", "GetEntity", "DataSubjects", "ChannelLabelling"];

type Subject = DataSubjectsQuery["subjects"][number];
type Via = NonNullable<Subject["via"]>;

const useSubjects = (target: MentionTarget) =>
  useDataSubjectsQuery({
    variables: { start: { kind: LINEAGE_KIND[target.kind], id: target.id }, up: SUBJECTS_UP },
    fetchPolicy: "cache-and-network",
  });

/** One entry per entity, nearest first, with every mention of it at that nearest depth. */
const byEntity = <T extends { mention: ListInstanceMentionFragment }>(rows: readonly T[]) => {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = row.mention.entity.id;
    groups.set(id, [...(groups.get(id) ?? []), row]);
  }
  return [...groups.entries()].map(([entity, entries]) => ({ entity, entries }));
};

/** The features linked, when not the whole thing: "soma, ais › start". */
const featuresOf = (mentions: readonly ListInstanceMentionFragment[]) => {
  const tags = [...new Set(mentions.map((mention) => featureTag(mention.feature)).filter(Boolean))];
  return tags.length ? tags.join(", ") : null;
};

/** The container a mention was said of, as a link where it has a page. */
const ViaLink = ({ via }: { via: Via }) => {
  const object = { id: via.id, name: via.name };
  const className = "hover:underline";
  switch (via.kind) {
    case LineageNodeKind.Dataset:
      return <MikroArrayDataset.DetailLink object={object} className={className}>{via.name}</MikroArrayDataset.DetailLink>;
    case LineageNodeKind.TableDataset:
      return <MikroTableDataset.DetailLink object={object} className={className}>{via.name}</MikroTableDataset.DetailLink>;
    case LineageNodeKind.SparseDataset:
      return <MikroSparseDataset.DetailLink object={object} className={className}>{via.name}</MikroSparseDataset.DetailLink>;
    case LineageNodeKind.ScalarDataset:
      return <MikroScalarDataset.DetailLink object={object} className={className}>{via.name}</MikroScalarDataset.DetailLink>;
    default:
      return <span>{via.name}</span>;
  }
};

/** The header's menu: undo the link this page made ("Delete as measurement"), the thing stays. */
const UnlinkMenu = ({ mentions, verb }: { mentions: readonly ListInstanceMentionFragment[]; verb: InstanceVerb }) => {
  const [remove] = useDeleteInstanceMentionMutation({ refetchQueries: AFTER_UNLINK });
  const label = verb === InstanceVerb.Measures ? "Delete as measurement" : "Delete as marked structure";
  const unlink = () =>
    Promise.all(mentions.map((mention) => remove({ variables: { id: mention.id } }))).catch(
      reportErrorAs("Couldn't unlink it"),
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label="More">
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem variant="destructive" onSelect={() => void unlink()}>
          <Unlink />
          {label}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Nothing linked: the search to say what it is, in the middle of the whole sidebar. */
const NothingLinked = ({ target, children }: { target: MentionTarget; children: ReactNode }) => (
  <div className="flex min-h-full flex-1 flex-col items-center justify-center gap-3 p-6">
    <p className="max-w-xs text-center text-xs text-muted-foreground">{children}</p>
    <div className="w-full max-w-sm">
      <LinkFeature target={target} />
    </div>
  </div>
);

/** Past `UNFOLDED`, the rest by name, each a link to its page. */
const AndMore = ({ rest }: { rest: readonly { mention: ListInstanceMentionFragment }[] }) =>
  rest.length > 0 ? (
    <p className="text-xs text-muted-foreground">
      Also:{" "}
      {rest.map(({ mention }, index) => (
        <span key={mention.entity.id}>
          {index > 0 && ", "}
          <MikroEntity.DetailLink object={mention.entity} className="text-foreground hover:underline">
            {mention.entity.name}
          </MikroEntity.DetailLink>
        </span>
      ))}
    </p>
  ) : null;

/**
 * Data's knowledge: the sample it measures, unfolded (where it is kept, its story, projects
 * and attributes), with "Delete as measurement" at the top right. Derived data (a mask, a
 * table measured on an image, a crop) says nothing of its own and shows its source's sample,
 * through that source. While nothing is known either way, the search to link one fills the
 * sidebar.
 */
const DataKnowledge = ({ target }: { target: MentionTarget }) => {
  const { data, error } = useSubjects(target);
  if (error) return <ErrorNote error={error} title="Couldn't load what the data is about" className="m-3" />;
  if (!data) return null;
  const groups = byEntity(data.subjects);
  if (groups.length === 0) {
    return <NothingLinked target={target}>Not linked to anything yet. Say which sample this was taken of.</NothingLinked>;
  }
  return (
    <div className="grid gap-6 p-3">
      {groups.slice(0, UNFOLDED).map(({ entity, entries }) => {
        const own = entries.filter((entry) => entry.depth === 0).map((entry) => entry.mention);
        const via = entries.find((entry) => entry.via)?.via;
        const features = featuresOf(entries.map((entry) => entry.mention));
        return (
          <AboutEntity
            key={entity}
            id={entity}
            action={own.length > 0 ? <UnlinkMenu mentions={own} verb={InstanceVerb.Measures} /> : undefined}
            note={
              own.length === 0 && via ? (
                <>
                  {features && <>{features} · </>}through <ViaLink via={via} />
                </>
              ) : (
                features
              )
            }
          />
        );
      })}
      <AndMore rest={groups.slice(UNFOLDED).map(({ entries }) => entries[0]!)} />
    </div>
  );
};

/** A sample a shape lies in, folded: its name, unfolding to all of it. */
const ContainedBy = ({ entity, entries }: { entity: string; entries: readonly Subject[] }) => {
  const { mention, via } = entries[0]!;
  return (
    <Collapsible className="rounded-xl border border-border/50 bg-muted/20">
      <CollapsibleTrigger className="group flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left">
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium">{mention.entity.name}</span>
          <span className="text-muted-foreground"> · {mention.entity.kind.label}</span>
        </span>
      </CollapsibleTrigger>
      {via && (
        <p className="-mt-1 truncate px-3 pb-2 pl-8 text-xs text-muted-foreground">
          measured by <ViaLink via={via} />
        </p>
      )}
      <CollapsibleContent className="border-t border-border/50 p-3">
        <AboutEntity id={entity} header={false} />
      </CollapsibleContent>
    </Collapsible>
  );
};

/**
 * A shape's knowledge: the structure it marks first (a cell, a nucleus), unfolded, with
 * "Delete as marked structure" at its top right; a kind it only classifies ("a Neuron's AIS")
 * as a row. Under it, "Contained by": the sample the image it is drawn over measures, folded,
 * unfolding to its details. While it marks nothing and lies in no known sample, the search to
 * link it fills the sidebar.
 */
const ShapeKnowledge = ({ target }: { target: MentionTarget }) => {
  const marks = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  const classified = useClassified(target);
  const subjects = useSubjects(target);
  const [deleteClass] = useDeleteClassMentionMutation({ refetchQueries: ["GetClassMentions"] });
  const error = marks.error ?? subjects.error;
  if (error) return <ErrorNote error={error} title="Couldn't load what the shape marks" className="m-3" />;
  if (!marks.data || !subjects.data || !classified.loaded) return null;

  const marked = byEntity(marks.data.instanceMentions.map((mention) => ({ mention })));
  const containers = byEntity(subjects.data.subjects.filter((subject) => subject.depth > 0));
  const marksSomething = marked.length > 0 || classified.rows.length > 0;
  if (!marksSomething && containers.length === 0) {
    return <NothingLinked target={target}>Marks nothing yet. Say which structure this shape shows.</NothingLinked>;
  }

  return (
    <div className="grid gap-6 p-3">
      {marked.slice(0, UNFOLDED).map(({ entity, entries }) => (
        <AboutEntity
          key={entity}
          id={entity}
          action={<UnlinkMenu mentions={entries.map((entry) => entry.mention)} verb={InstanceVerb.Marks} />}
          note={featuresOf(entries.map((entry) => entry.mention))}
        />
      ))}
      <AndMore rest={marked.slice(UNFOLDED).map(({ entries }) => entries[0]!)} />
      {classified.rows.map((mention) => (
        <div key={mention.id} className="group flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">
            <MikroEntityKind.DetailLink object={mention.kind} className="font-medium">
              {anyOf(mention.kind.label, mention.feature)}
            </MikroEntityKind.DetailLink>
            <span className="text-muted-foreground"> · no particular one</span>
          </span>
          <button
            type="button"
            className="opacity-0 transition-opacity group-hover:opacity-100"
            onClick={() => deleteClass({ variables: { id: mention.id } }).catch(reportErrorAs("Couldn't unlink it"))}
            aria-label="Unlink"
          >
            <X className="h-3 w-3 text-muted-foreground" />
          </button>
        </div>
      ))}
      {/* Until it names a particular thing, the search stays: saying which one replaces "a Neuron's AIS". */}
      {marked.length === 0 && <LinkFeature target={target} />}
      {containers.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Contained by</h3>
          {containers.map(({ entity, entries }) => (
            <ContainedBy key={entity} entity={entity} entries={entries} />
          ))}
        </section>
      )}
    </div>
  );
};

/**
 * What this data says about things (a `knowledge` page section on mikro's data pages): for
 * data, the sample it (or what it was made from) measures; for a shape, the structure it
 * marks and the sample it lies in.
 */
export const KnowledgeSection = ({ identifier, object }: { identifier: string; object: Object }) => {
  const target = targetOf(identifier, object.id);
  if (!target) return null;
  return target.kind === "annotation" ? <ShapeKnowledge target={target} /> : <DataKnowledge target={target} />;
};
