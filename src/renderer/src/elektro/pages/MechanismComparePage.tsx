import { HomeSection } from "@/core/layout/ModuleHome";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { ElektroMechanism } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { useSearchParams } from "react-router-dom";
import { useGetMechanismQuery } from "../api/graphql";
import { ComparePicker, MechanismCompare } from "../components/mechanism/MechanismCompare";
import { ELEKTRO_HELP } from "../help";
import { shortHash } from "../lib/mechanisms";

const Chip = ({ label, name, hash }: { label: string; name: string; hash: string }) => (
  <span className="flex items-center gap-1.5">
    <span className="text-xs font-semibold text-muted-foreground">{label}</span>
    <span className="text-sm">{name}</span>
    <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]" title={hash}>
      {shortHash(hash)}
    </span>
  </span>
);

/** One mechanism against another (`?with=`), or the picker for the other. */
export const MechanismComparePage = asDetailQueryRoute(useGetMechanismQuery, ({ data }) => {
  const a = data.mechanism;
  const [params, setParams] = useSearchParams();
  const other = params.get("with");
  const pick = (id: string | null) => setParams(id ? { with: id } : {}, { replace: false });
  const b = useGetMechanismQuery({ variables: { id: other ?? "" }, skip: !other });

  return (
    <ElektroMechanism.ModelPage
      object={a}
      title={`Compare ${a.name}`}
      help={ELEKTRO_HELP.mechanismCompare}
      pageActions={<ElektroMechanism.ObjectButton alwaysShow object={a} />}
    >
      <div className="flex min-w-0 flex-col gap-6 px-3 pb-6 pt-6">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Chip label="A" name={a.name} hash={a.hash} />
          {b.data && (
            <>
              <span className="text-muted-foreground">against</span>
              <Chip label="B" name={b.data.mechanism.name} hash={b.data.mechanism.hash} />
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => pick(null)}>
                Choose another
              </Button>
            </>
          )}
        </header>

        {!other ? (
          <HomeSection title="Compare with">
            <ComparePicker self={a} onPick={pick} />
          </HomeSection>
        ) : b.error ? (
          <QueryError error={b.error} onRetry={() => b.refetch()} />
        ) : b.data ? (
          <MechanismCompare a={a} b={b.data.mechanism} />
        ) : null}
      </div>
    </ElektroMechanism.ModelPage>
  );
});

export default MechanismComparePage;
