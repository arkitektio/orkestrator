import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Badge } from "@/core/ui/badge";
import { MikroAnnotation, MikroCoordinateSystem, MikroScene } from "@/core/linkers";
import Timestamp from "@/core/ui/timestamp";

import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { GetAnnotationQuery, LineageNodeKind, Origin, useGetSubjectValuesQuery } from "../../api/graphql";
import { lensSmart } from "../../linkers";
import { TRACED_ON, VISIBLE } from "../scene/platform/model/judgedRoles";
import { AnnotationGlyph } from "../annotations/AnnotationGlyph";
import { residentLabel } from "../coordinates/residents";
import { LineageLink } from "../lineage/LineageLink";

type PageAnnotation = GetAnnotationQuery["annotation"];

/**
 * Everything about one drawn shape that is not the shape on screen: what it
 * is, where it was drawn, which slices it is pinned to, and whether the
 * placement the viewport is showing it at is still the one it was drawn under.
 *
 * The staleness line is the reason this rail exists rather than a caption. An
 * annotation stores raw vectors in its collection's space and the transform
 * version they were drawn under; re-registering that space moves every shape in
 * it without touching a single vector. A shape whose `createdWithTransforms`
 * lags is drawn somewhere its author never put it, and nothing else on the page
 * can say so.
 */
export const AnnotationInfoSidebar = ({
  annotation,
}: {
  annotation: PageAnnotation;
}) => {
  const system = annotation.coordinateSystem;
  const stale =
    system != null && annotation.createdWithTransforms < system.transformVersion;

  return (
    <div className="flex flex-col gap-4 overflow-y-auto p-4">
      <div className="flex flex-row items-start gap-3">
        <div className="h-12 w-12 shrink-0">
          <AnnotationGlyph annotation={annotation} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <MikroAnnotation.DetailLink
            object={annotation}
            className="break-all text-lg font-semibold"
          >
            {annotation.name}
          </MikroAnnotation.DetailLink>
          <Badge variant="outline" className="w-fit text-[0.625rem]">
            {annotation.kind}
          </Badge>
          {annotation.description && (
            <p className="text-sm text-muted-foreground">
              {annotation.description}
            </p>
          )}
        </div>
      </div>

      <ShapeJudgement annotation={annotation} />

      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold">Collection</div>
        <span className="break-all text-sm">{annotation.collection.name}</span>
        {annotation.collection.description && (
          <p className="text-xs text-muted-foreground">
            {annotation.collection.description}
          </p>
        )}
        {annotation.collection.scene ? (
          <MikroScene.DetailLink
            object={annotation.collection.scene}
            className="text-xs text-muted-foreground hover:text-primary"
          >
            drawn on {annotation.collection.scene.name}
          </MikroScene.DetailLink>
        ) : (
          // Not an error: a collection minted over a dataset rather than for a
          // scene has nowhere to open, and the page says so instead of a
          // viewport.
          <span className="text-xs text-muted-foreground">
            Freestanding collection — no scene to open it in.
          </span>
        )}
      </div>

      {/* The pins. An axis the shape does not pin, it SPANS — so the absence of
          a row is a fact about the shape, not a missing value. */}
      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold">Pinned to</div>
        {annotation.coordinates.length === 0 ? (
          <span className="text-xs text-muted-foreground">
            Nothing — it spans every axis of its space.
          </span>
        ) : (
          <div className="flex flex-row flex-wrap gap-1">
            {annotation.coordinates.map((coordinate) => (
              <Badge
                key={coordinate.name}
                variant="secondary"
                className="px-1 py-0 font-mono text-[0.625rem] font-normal"
              >
                {coordinate.name}={coordinate.value}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {annotation.intrinsicBbox && (
        <div className="flex flex-col gap-1">
          {/* The box in the nearest INTRINSIC space the collection's chain
              reaches — pixels of the thing drawn over, not the scene's µm. */}
          <div className="text-xs font-semibold">Intrinsic bounds</div>
          <div className="font-mono text-[0.625rem] text-muted-foreground">
            min [{annotation.intrinsicBbox.min.join(", ")}]
          </div>
          <div className="font-mono text-[0.625rem] text-muted-foreground">
            max [{annotation.intrinsicBbox.max.join(", ")}]
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold">Drawing space</div>
        {system ? (
          <>
            <MikroCoordinateSystem.DetailLink
              object={system}
              className="ellipsis break-all font-mono text-2xs text-muted-foreground"
            >
              {system.name}
            </MikroCoordinateSystem.DetailLink>
            <div className="font-mono text-[0.625rem] text-muted-foreground">
              {system.axes.map((axis) => axis.name).join(" × ") || "no axes"}
            </div>
            <div className="flex flex-row flex-wrap gap-1">
              <Badge variant="outline" className="text-[0.625rem]">
                {residentLabel(system)}
              </Badge>
              {stale ? (
                <Badge variant="destructive" className="text-[0.625rem]">
                  drawn at v{annotation.createdWithTransforms} · space at v
                  {system.transformVersion}
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[0.625rem]">
                  placement current
                </Badge>
              )}
            </div>
            {stale && (
              <p className="text-xs text-muted-foreground">
                The registrations of this space changed after the shape was
                drawn, so where you see it now is not where it was put.
              </p>
            )}
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            This annotation names no coordinate system.
          </span>
        )}
      </div>

      <ShapeValues annotation={annotation.id} />
      <ShapeLineage annotation={annotation} />
    </div>
  );
};

const HEADING = "text-xs font-semibold";

/** An exact date for the title of a relative one. */
const absolute = (date: unknown) => {
  const parsed = new Date(String(date));
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toLocaleString();
};

/**
 * How the shape came to be. A JUDGED shape is a person's statement about the
 * data they looked at, not something a rerun reproduces, so the rail says who
 * drew it, what they were looking at (`judgedSources`: the layer it was
 * traced on and the others on screen), when, and through which app and task. A COMPUTED shape
 * names the same facts about the run that made it.
 *
 * Rows are absent rather than "unknown": the user FKs are SET_NULL, a shape
 * from before the time was kept has no date, and a shape drawn over nothing
 * judged on no lens.
 */
const ShapeJudgement = ({ annotation }: { annotation: PageAnnotation }) => {
  const judged = annotation.origin === Origin.Judged;
  const by = annotation.creator?.sub;
  // Only when someone else asked for it: an assigner who drew it themselves
  // says nothing the "By" row has not.
  const askedBy = annotation.assigner?.sub && annotation.assigner.sub !== by ? annotation.assigner.sub : undefined;
  const client = annotation.creatorClient?.clientId;
  const task = annotation.createdThrough;
  const sources = annotation.judgedSources.flatMap((source) => (source.lens ? [{ ...source, lens: source.lens }] : []));
  // The app's words for the part each lens played (`judgedRoles.ts`): the one
  // the shape follows first, then what was merely on screen. A role this app
  // does not know (or none) still lists, under a plain heading.
  const groups = [
    { label: "Traced on", lenses: sources.filter((source) => source.role === TRACED_ON) },
    { label: "Also on screen", lenses: sources.filter((source) => source.role === VISIBLE) },
    {
      label: judged ? "Looking at" : "Made from",
      lenses: sources.filter((source) => source.role !== TRACED_ON && source.role !== VISIBLE),
    },
  ].filter((group) => group.lenses.length > 0);

  return (
    <div className="flex flex-col gap-1.5" data-testid="annotation-judgement">
      <div className="flex flex-row items-center gap-2">
        <span className={HEADING}>{judged ? "Judged" : "Computed"}</span>
        <span className="text-[0.625rem] text-muted-foreground">
          {judged ? "a person drew it" : "a function made it"}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-xs">
        {by && (
          <>
            <dt className="text-muted-foreground">By</dt>
            <dd className="min-w-0">
              <StructureDisplay identifier="@lok/user" id={by} variant="inline" />
            </dd>
          </>
        )}
        {askedBy && (
          <>
            <dt className="text-muted-foreground">Asked by</dt>
            <dd className="min-w-0">
              <StructureDisplay identifier="@lok/user" id={askedBy} variant="inline" />
            </dd>
          </>
        )}
        {annotation.createdAt && (
          <>
            <dt className="text-muted-foreground">When</dt>
            <dd className="min-w-0 tabular-nums" title={absolute(annotation.createdAt)}>
              <Timestamp date={annotation.createdAt} relative />
            </dd>
          </>
        )}
        {client && (
          <>
            <dt className="text-muted-foreground">Via</dt>
            <dd className="min-w-0">
              <StructureDisplay identifier="@lok/client" by="clientId" id={client} />
            </dd>
          </>
        )}
        {task && (
          <>
            <dt className="text-muted-foreground">Through</dt>
            <dd className="min-w-0">
              <StructureDisplay identifier="@rekuest/task" id={task.taskId} variant="chip" />
            </dd>
          </>
        )}
      </dl>

      {/* What the person had in front of them while drawing, in the order
          they declared it: metadata only, it neither pins nor places the shape. */}
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{group.label}</span>
          {group.lenses.map(({ id, lens }) => {
            const Smart = lensSmart(lens.__typename);
            return (
              <Smart.DetailLink
                key={id}
                object={lens}
                className="flex min-w-0 flex-col rounded-md px-1.5 py-1 hover:bg-muted"
              >
                <span className="truncate text-sm">{lens.title}</span>
                {/* The container, and what the lens selects in it that its
                    title does not already say. */}
                <span className="truncate text-[0.625rem] text-muted-foreground">
                  {[lens.origin !== lens.title ? lens.origin : null, lens.detail || null].filter(Boolean).join(" · ") || "whole"}
                </span>
              </Smart.DetailLink>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/**
 * The values recorded about this shape, judged or computed, and a way to judge
 * it. A judged value says who stated it; a computed one, the task that ran.
 */
const ShapeValues = ({ annotation }: { annotation: string }) => {
  const { openDialog } = useDialog();
  const { data } = useGetSubjectValuesQuery({
    variables: { filters: { derivedFrom: { kind: "annotation", id: annotation }, current: true } },
  });
  const values = data?.scalarDatasets ?? [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-row items-center justify-between">
        <span className={HEADING}>Values</span>
        <Button size="sm" variant="outline" onClick={() => openDialog("judgeannotation", { annotation }, { size: "medium" })}>
          Judge…
        </Button>
      </div>
      {values.map((value) => {
        const judged = value.origin === Origin.Judged;
        return (
          <div key={value.id} className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 flex-row items-baseline gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{value.key}</span>
              <span className="shrink-0">{value.code ?? `${value.magnitude ?? ""}${value.unit ? ` ${value.unit}` : ""}`}</span>
            </div>
            <div className="flex min-w-0 flex-row flex-wrap items-center gap-x-1.5 text-[0.625rem] text-muted-foreground">
              <span>{judged ? "judged" : "computed"}</span>
              {judged && value.creator && (
                <>
                  <span>by</span>
                  <StructureDisplay identifier="@lok/user" id={value.creator.sub} variant="inline" />
                </>
              )}
              {!judged && value.createdThrough && (
                <StructureDisplay identifier="@rekuest/task" id={value.createdThrough.taskId} variant="chip" />
              )}
              <span title={absolute(value.createdAt)}>
                <Timestamp date={value.createdAt} relative />
              </span>
              {/* A restatement: someone (perhaps the same person) said it
                  before and changed their mind. */}
              {value.supersedes && <span>· revised</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * The shapes this one was made from, and the shapes made from it: one hop each
 * way, with the graph a click away. A record of the act (`AnnotationSource`),
 * not of geometry: both shapes are placed by their own collections.
 */
const ShapeLineage = ({ annotation }: { annotation: PageAnnotation }) => {
  // `derivedFrom` lists shape sources only, so both are set.
  const sources = annotation.derivedFrom.flatMap((link) =>
    link.source && link.relation ? [{ ...link, source: link.source, relation: link.relation }] : [],
  );
  const made = annotation.derivedAnnotations;
  if (sources.length === 0 && made.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="text-xs font-semibold">Lineage</div>
      {sources.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Made from</span>
          {sources.map((link) => (
            <div key={link.id} className="flex min-w-0 flex-row items-baseline gap-2 text-sm">
              <Badge variant="outline" className="shrink-0 text-[0.625rem]">
                {link.relation.toLowerCase()}
              </Badge>
              <MikroAnnotation.DetailLink object={link.source} className="min-w-0 truncate">
                {link.source.name}
              </MikroAnnotation.DetailLink>
              {link.reason && <span className="min-w-0 truncate text-xs text-muted-foreground">{link.reason}</span>}
            </div>
          ))}
        </div>
      )}
      {made.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Made into</span>
          {made.map((child) => (
            <MikroAnnotation.DetailLink key={child.id} object={child} className="min-w-0 truncate text-sm">
              {child.name}
            </MikroAnnotation.DetailLink>
          ))}
        </div>
      )}
      <LineageLink kind={LineageNodeKind.Annotation} id={annotation.id} />
    </div>
  );
};
