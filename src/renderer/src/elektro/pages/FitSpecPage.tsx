import { HomeSection } from "@/core/layout/ModuleHome";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { ElektroFitSpec, ElektroNeuronModel } from "@/core/linkers";
import { formatQuantityText } from "@/core/util/units";
import { BoundsTransform, DetailFitSpecFragment, useGetFitSpecQuery } from "../api/graphql";
import { FitLossCurves } from "../components/fitspec/FitHistoryView";
import NeuronModelCard from "../components/cards/NeuronModelCard";
import { Fact } from "../components/sidebars/sidebarParts";
import { ELEKTRO_HELP } from "../help";
import { describeFree } from "../lib/fitSpec";
import { shortHash } from "../lib/mechanisms";

const TH = "px-3 py-1.5 text-left text-xs font-medium text-muted-foreground";
const TD = "px-3 py-1.5 text-xs";

const FreeValues = ({ free }: { free: DetailFitSpecFragment["free"] }) => (
  <div className="overflow-hidden rounded-lg border border-border/60">
    <table className="w-full">
      <thead className="bg-muted/50">
        <tr>
          <th className={TH}>Value</th>
          <th className={`${TH} text-right`}>Lower</th>
          <th className={`${TH} text-right`}>Upper</th>
          <th className={TH}>Scale</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/60">
        {free.map((f, i) => (
          <tr key={i}>
            <td className={`${TD} font-mono`}>{describeFree(f)}</td>
            <td className={`${TD} text-right font-mono tabular-nums`}>{formatQuantityText(f.bounds.lower)}</td>
            <td className={`${TD} text-right font-mono tabular-nums`}>{formatQuantityText(f.bounds.upper)}</td>
            <td className={TD}>{f.bounds.transform === BoundsTransform.Log ? "log" : "linear"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const FitRuns = ({ runs }: { runs: DetailFitSpecFragment["fitRuns"] }) => (
  <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
    {runs.map(({ model, fit }) => (
      <div key={model.id} className="flex flex-col gap-1">
        <NeuronModelCard item={model} />
        {fit && (
          <span className="px-1 font-mono text-[11px] text-muted-foreground">
            {fit.optimizer} · {fit.steps} steps · loss {fit.loss.toPrecision(3)}
          </span>
        )}
      </div>
    ))}
  </div>
);

/** A fit spec: what it frees on its model, and the models fitted with it. Its actions run fits. */
export const FitSpecPage = asDetailQueryRoute(useGetFitSpecQuery, ({ data }) => {
  const spec = data.fitSpec;

  return (
    <ElektroFitSpec.ModelPage
      object={spec}
      title={spec.name}
      help={ELEKTRO_HELP.fitSpec}
      actions={<ElektroFitSpec.Actions object={spec} />}
      pageActions={<ElektroFitSpec.ObjectButton alwaysShow object={spec} />}
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <div className="flex flex-col gap-1 p-4">
            <Fact label="Model" value={spec.neuronModel.name} />
            <Fact label="Free values" value={spec.free.length} />
            <Fact label="Fitted models" value={spec.fitRuns.length} />
            <Fact label="Hash" value={<span title={spec.hash}>{shortHash(spec.hash)}</span>} />
            <Fact label="Created" value={new Date(spec.createdAt).toLocaleString()} />
          </div>
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="FitSpecDetail"
    >
      <div className="flex min-w-0 flex-col gap-6 px-3 pb-6 pt-6">
        <header className="flex min-w-0 flex-col gap-1.5">
          <h1 className="break-words text-2xl font-semibold tracking-tight">{spec.name}</h1>
          <div className="text-sm text-muted-foreground">
            Fit spec on{" "}
            <ElektroNeuronModel.DetailLink object={spec.neuronModel} className="text-foreground hover:underline">
              {spec.neuronModel.name}
            </ElektroNeuronModel.DetailLink>
          </div>
          {spec.description && <p className="text-sm text-muted-foreground">{spec.description}</p>}
        </header>

        <HomeSection title="Free values">
          <FreeValues free={spec.free} />
        </HomeSection>

        <HomeSection title="Fitted with it">
          {spec.fitRuns.length > 0 ? (
            <div className="flex flex-col gap-4">
              <FitLossCurves specId={spec.id} />
              <FitRuns runs={spec.fitRuns} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nothing yet. Run a fit from the action button above; it publishes the fitted model here.
            </p>
          )}
        </HomeSection>
      </div>
    </ElektroFitSpec.ModelPage>
  );
});

export default FitSpecPage;
