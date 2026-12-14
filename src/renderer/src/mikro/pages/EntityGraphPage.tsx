import { NotFound } from "@/core/layout/fallbacks/NotFound";
import { PageLayout } from "@/core/layout/PageLayout";
import { renderQueryState } from "@/core/layout/routes/queryState";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/core/ui/tabs";
import { useParams, useSearchParams } from "react-router-dom";
import { EntityGraphLineage, EntityGraphRootKind, useGetEntityGraphQuery } from "../api/graphql";
import { rootKindFromSegment } from "../components/entitygraph/entityGraph";
import { EntityLineageFlow } from "../components/entitygraph/EntityLineageFlow";
import { DEFAULT_DEPTH, type GraphView, INCLUDE, viewFromParam } from "../components/entitygraph/pictures";
import { RelationsGraphFlow } from "../components/entitygraph/RelationsGraphFlow";
import { GRAPH_VIEWS } from "../components/entitygraph/views";
import { MIKRO_HELP } from "../help";

const DEPTHS = [1, 2, 3, 4, 5] as const;

/** Which way the lineage walks, `?way=`. */
const WAYS: { value: EntityGraphLineage; label: string }[] = [
  { value: EntityGraphLineage.Both, label: "Both ways" },
  { value: EntityGraphLineage.Up, label: "Where it came from" },
  { value: EntityGraphLineage.Down, label: "What came of it" },
];

/**
 * The two graphs around an entity, an event or a project's members, at
 * `/mikro/entitygraph/:kind/:id` (`?view=`), kept apart: its LINEAGE, on a
 * time axis (the events each thing went through, what it was made from and
 * into; `?way=` walks only up or down), and its RELATIONS, timeless (what is
 * part of what, and the curated relations between them). A project opens on
 * its relations, the rest on their lineage; `?depth=` says how many steps out
 * it walks. The old `?view=parts` opens the relations.
 */
export const EntityGraphPage = () => {
  const { kind: segment, id } = useParams();
  const kind = rootKindFromSegment(segment);
  const [params, setParams] = useSearchParams();
  const view: GraphView = viewFromParam(params.get("view")) ?? (kind === EntityGraphRootKind.Project ? "relations" : "lineage");
  const way = view === "lineage" ? (WAYS.find((w) => w.value.toLowerCase() === params.get("way"))?.value ?? EntityGraphLineage.Both) : EntityGraphLineage.Both;
  const askedDepth = Number(params.get("depth"));
  const depth = DEPTHS.includes(askedDepth as (typeof DEPTHS)[number]) ? askedDepth : DEFAULT_DEPTH[view];

  const set = (key: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === null) next.delete(key);
        else next.set(key, value);
        // Each view has its own default reach.
        if (key === "view") next.delete("depth");
        return next;
      },
      { replace: true },
    );

  const query = useGetEntityGraphQuery({
    variables: { start: { kind: kind!, id: id! }, depth, include: INCLUDE[view], lineage: way },
    skip: !kind || !id,
    fetchPolicy: "cache-and-network",
  });

  if (!kind || !id) return <NotFound />;
  const fallback = renderQueryState(query);
  if (fallback !== undefined) return <>{fallback}</>;

  const graph = query.data!.entityGraph;
  const roots = graph.nodes.filter((node) => graph.roots.includes(node.key));
  const name = kind === EntityGraphRootKind.Project ? "the project" : (roots[0]?.name ?? "it");

  return (
    <PageLayout
      title={`${GRAPH_VIEWS[view].label} of ${name}`}
      help={MIKRO_HELP.entityGraph}
      // "Graph › Entity › Sample 1331", not "Entitygraph › Entity › 3515".
      crumbs={{ entitygraph: "Graph", [id]: kind === EntityGraphRootKind.Project ? "Project" : (roots[0]?.name ?? id) }}
      pageActions={
        <>
          <Tabs value={view} onValueChange={(value) => set("view", value)}>
            <TabsList className="h-8">
              {(Object.keys(GRAPH_VIEWS) as GraphView[]).map((v) => {
                const { label, icon: Icon, hint } = GRAPH_VIEWS[v];
                return (
                  <TabsTrigger key={v} value={v} className="h-6 gap-1 px-3 text-xs" title={hint}>
                    <Icon className="h-3 w-3" /> {label}
                    <span className="text-[10px] text-muted-foreground">{v === "lineage" ? "over time" : "timeless"}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
          {view === "lineage" && (
            <Select value={way} onValueChange={(value) => set("way", value === EntityGraphLineage.Both ? null : value.toLowerCase())}>
              <SelectTrigger className="h-8 w-44 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WAYS.map((w) => (
                  <SelectItem key={w.value} value={w.value} className="text-xs">
                    {w.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={String(depth)} onValueChange={(value) => set("depth", value)}>
            <SelectTrigger className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEPTHS.map((d) => (
                <SelectItem key={d} value={String(d)} className="text-xs">
                  {d} {d === 1 ? "step" : "steps"} out
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      }
    >
      <div className="h-full w-full">
        {/* Keyed by start, view, way and depth: each is a new picture, not a merge. */}
        {view === "lineage" ? (
          <EntityLineageFlow key={`${kind}:${id}:${way}:${depth}`} answer={graph} lineage={way} />
        ) : (
          <RelationsGraphFlow key={`${kind}:${id}:${depth}`} answer={graph} />
        )}
      </div>
    </PageLayout>
  );
};

export default EntityGraphPage;
