import Timestamp from "@/core/ui/timestamp";
import { type RecentSamplesQuery, useDataSubjectsQuery, useRecentSamplesQuery } from "../../api/graphql";
import { KindTile } from "./kindIcons";
import { LINEAGE_KIND, type MentionTarget, SUBJECTS_UP } from "./mentionTargets";

export type RecentSample = RecentSamplesQuery["entities"][number];

/**
 * The newest samples, each one click from being what this data measures (the whole sample;
 * a part of one is the search's). Those it already measures are left out.
 */
export const useRecentSamples = (target: MentionTarget): RecentSample[] => {
  const { data } = useRecentSamplesQuery({ fetchPolicy: "cache-and-network" });
  // The sidebar has asked this already: what the data measures now.
  const subjects = useDataSubjectsQuery({
    variables: { start: { kind: LINEAGE_KIND[target.kind], id: target.id }, up: SUBJECTS_UP },
    fetchPolicy: "cache-first",
  });
  const measured = new Set(
    (subjects.data?.subjects ?? []).filter((subject) => subject.depth === 0).map((subject) => subject.mention.entity.id),
  );
  return (data?.entities ?? []).filter((sample) => !measured.has(sample.id));
};

/** One recent sample as a row reads: its kind's tile, name, kind (of what) and age. */
export const RecentSampleLine = ({ sample, linking }: { sample: RecentSample; linking?: boolean }) => (
  <>
    <KindTile kind={sample.kind} size="sm" />
    <span className="min-w-0 flex-1 truncate text-sm">
      <span className="font-medium">{linking ? `Linking ${sample.name}…` : sample.name}</span>
      <span className="text-muted-foreground">
        {" "}
        · {sample.kind.label}
        {sample.partOf && <> of {sample.partOf.name}</>}
      </span>
    </span>
    <span className="shrink-0 text-xs text-muted-foreground">
      <Timestamp date={sample.createdAt} relative />
    </span>
  </>
);

/** The recent samples under a folded search: nothing when there are none. */
export const RecentSampleList = ({
  samples,
  busy,
  linking,
  onPick,
}: {
  samples: readonly RecentSample[];
  busy: boolean;
  linking: string | null;
  onPick: (sample: RecentSample) => void;
}) =>
  samples.length > 0 ? (
    <section className="grid gap-1 pt-2">
      <h3 className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Recent samples</h3>
      <div className="grid">
        {samples.map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={busy}
            onClick={() => onPick(sample)}
            className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/60 disabled:opacity-50"
          >
            <RecentSampleLine sample={sample} linking={linking === sample.id} />
          </button>
        ))}
      </div>
    </section>
  ) : null;
