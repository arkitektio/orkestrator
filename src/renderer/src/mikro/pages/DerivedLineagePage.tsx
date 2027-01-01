import { NotFound } from "@/core/layout/fallbacks/NotFound";
import { PageLayout } from "@/core/layout/PageLayout";
import { renderQueryState } from "@/core/layout/routes/queryState";
import { Button } from "@/core/ui/button";
import { GitBranch } from "lucide-react";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useDerivedLineageQuery } from "../api/graphql";
import { matchesOf, parsePath, PathStep, serializePath, stepInputs, stepOptions } from "../components/lineage/derivedPath";
import { kindFromSegment, KIND_LABEL, lineageLink, mergeLineage, titleOf } from "../components/lineage/lineageGraph";
import { LineageFlow } from "../components/lineage/LineageFlow";
import { PathEditor } from "../components/lineage/PathEditor";
import { MIKRO_HELP } from "../help";

/**
 * What was made from one root along a path, at `/mikro/derived/:kind/:id`:
 * the steps on top (`?steps=`, so a path can be kept and sent), the ways down
 * that meet them as a lineage canvas below, asked again of the server
 * whenever a step changes. A tile a step matched says which.
 *
 * The step pickers offer what was made from the root at all, whatever the
 * path: the first answer, with no steps.
 */
export const DerivedLineagePage = () => {
  const { kind: segment, id } = useParams();
  const kind = kindFromSegment(segment);
  const [raw, setRaw] = useQueryState("steps", parseAsString);
  const steps = useMemo(() => parsePath(raw), [raw]);
  // What was unfolded in the last path's picture says nothing about the next one's.
  const [, setOpen] = useQueryState("open", parseAsString);
  const setSteps = (next: PathStep[]) => {
    setRaw(serializePath(next));
    setOpen(null);
  };

  const start = { kind: kind!, id: id! };
  const everything = useDerivedLineageQuery({
    variables: { start, steps: [], judgedShapes: true },
    skip: !kind || !id,
    fetchPolicy: "cache-and-network",
  });
  const filtered = useDerivedLineageQuery({
    variables: { start, steps: stepInputs(steps) },
    skip: !kind || !id || steps.length === 0,
    fetchPolicy: "cache-and-network",
  });

  const options = useMemo(
    () =>
      everything.data
        ? stepOptions(mergeLineage(null, everything.data.lineage))
        : { apps: [], actions: [], kinds: [] },
    [everything.data],
  );

  if (!kind || !id) return <NotFound />;
  const fallback = renderQueryState(everything);
  if (fallback !== undefined) return <>{fallback}</>;

  const root = everything.data!.lineage.nodes.find((node) => node.key === everything.data!.lineage.root);
  const rootName = (root && titleOf(root)) || KIND_LABEL[kind];
  // The previous path's picture stays while the next one loads.
  const answer = steps.length === 0 ? everything.data!.lineage : (filtered.data ?? filtered.previousData)?.lineage;
  const found = answer ? matchesOf(answer.nodes, steps) : [];

  return (
    <PageLayout
      title={`Derived from ${rootName}`}
      help={MIKRO_HELP.lineage}
      pageActions={
        <Button asChild variant="outline" size="sm">
          <Link to={lineageLink(kind, id)}>
            <GitBranch className="mr-2 h-3.5 w-3.5" /> Whole lineage
          </Link>
        </Button>
      }
    >
      <div className="flex h-full w-full flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2">
          <PathEditor rootName={rootName} steps={steps} options={options} onChange={setSteps} />
          <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {steps.length === 0
              ? "Everything made from it. Add a step to narrow it to one way down."
              : filtered.loading && !filtered.data
                ? "Looking…"
                : found.length === 0
                  ? "Nothing made from it meets these steps."
                  : `${found.length} ${found.length === 1 ? "match" : "matches"} for step ${steps.length}`}
            {answer?.truncated && " Not everything is shown."}
          </span>
        </div>
        <div className="relative min-h-0 flex-1">
          {answer && (
            // A new path is a new picture, never a merge into the last one.
            <LineageFlow key={`${answer.root}|${raw ?? ""}|${answer === filtered.previousData?.lineage}`} answer={answer} openAll />
          )}
        </div>
      </div>
    </PageLayout>
  );
};

export default DerivedLineagePage;
