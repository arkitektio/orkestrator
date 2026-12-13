import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { ElektroMechanism } from "@/core/linkers";
import { buttonVariants } from "@/core/ui/button";
import { FunctionSquare, GitCompare } from "lucide-react";
import { useGetMechanismQuery } from "../api/graphql";
import { MechanismBehaviour } from "../components/mechanism/MechanismBehaviour";
import { ELEKTRO_HELP } from "../help";
import { shortHash } from "../lib/mechanisms";

/** A mechanism's simulators: gates, steady state, voltage and current clamp, scheme, smoothness. */
export const MechanismSimulatePage = asDetailQueryRoute(useGetMechanismQuery, ({ data }) => {
  const mechanism = data.mechanism;
  return (
    <ElektroMechanism.ModelPage
      object={mechanism}
      title={`Simulate ${mechanism.name}`}
      help={ELEKTRO_HELP.mechanismSimulate}
      pageActions={
        <>
          <ElektroMechanism.DetailLink object={mechanism} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FunctionSquare className="size-4" /> Equations
          </ElektroMechanism.DetailLink>
          <ElektroMechanism.DetailLink object={mechanism} subroute="compare" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <GitCompare className="size-4" /> Compare
          </ElektroMechanism.DetailLink>
          <ElektroMechanism.ObjectButton alwaysShow object={mechanism} />
        </>
      }
    >
      <div className="flex min-w-0 flex-col gap-4 px-3 pb-6 pt-6">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{mechanism.name}</h1>
          <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs" title={mechanism.hash}>
            {shortHash(mechanism.hash)}
          </span>
        </header>
        <MechanismBehaviour
          definition={mechanism.definition}
          mechanismId={mechanism.id}
          hash={mechanism.hash}
          pinned={mechanism.neuronModels.length > 0}
        />
      </div>
    </ElektroMechanism.ModelPage>
  );
});

export default MechanismSimulatePage;
