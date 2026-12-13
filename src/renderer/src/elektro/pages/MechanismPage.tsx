import { HomeSection } from "@/core/layout/ModuleHome";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { ElektroMechanism } from "@/core/linkers";
import { buttonVariants } from "@/core/ui/button";
import { CodeBlock } from "@/core/ui/markdown";
import { Activity, GitCompare } from "lucide-react";
import { MechanismFragment, useGetMechanismQuery } from "../api/graphql";
import NeuronModelCard from "../components/cards/NeuronModelCard";
import { Equations } from "../components/mechanism/Equations";
import { Revisions } from "../components/mechanism/MechanismCompare";
import { MechanismInfoSidebar } from "../components/sidebars/MechanismInfoSidebar";
import { ELEKTRO_HELP } from "../help";
import { shortHash } from "../lib/mechanisms";

const TH = "px-3 py-1.5 text-left text-xs font-medium text-muted-foreground";
const TD = "px-3 py-1.5 text-xs";

const Chips = ({ label, names }: { label: string; names: string[] }) =>
  names.length > 0 ? (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 text-xs text-muted-foreground">{label}</span>
      {names.map((name) => (
        <span key={name} className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
          {name}
        </span>
      ))}
    </div>
  ) : null;

const Parameters = ({ parameters }: { parameters: MechanismFragment["parameters"] }) => (
  <div className="overflow-hidden rounded-lg border border-border/60">
    <table className="w-full">
      <thead className="bg-muted/50">
        <tr>
          <th className={TH}>Name</th>
          <th className={TH}>Dimension</th>
          <th className={TH}>Unit</th>
          <th className={`${TH} text-right`}>Default</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/60">
        {parameters.map((param) => (
          <tr key={param.name} title={param.description ?? undefined}>
            <td className={`${TD} font-mono`}>{param.name}</td>
            <td className={TD}>{param.dimension}</td>
            <td className={`${TD} font-mono`}>{param.unit}</td>
            <td className={`${TD} text-right font-mono tabular-nums`}>{param.default}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Ions = ({ ions }: { ions: MechanismFragment["ions"] }) => (
  <div className="overflow-hidden rounded-lg border border-border/60">
    <table className="w-full">
      <thead className="bg-muted/50">
        <tr>
          <th className={TH}>Species</th>
          <th className={TH}>Valence</th>
          <th className={TH}>Reads</th>
          <th className={TH}>Writes current</th>
          <th className={TH}>Concentration state</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/60">
        {ions.map((ion) => (
          <tr key={ion.species}>
            <td className={`${TD} font-mono`}>{ion.species}</td>
            <td className={`${TD} tabular-nums`}>{ion.valence}</td>
            <td className={`${TD} font-mono`}>{ion.reads.join(", ") || "—"}</td>
            <td className={TD}>{ion.writesCurrent ? "yes" : "no"}</td>
            <td className={`${TD} font-mono`}>{ion.concentrationState ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const MechanismPage = asDetailQueryRoute(useGetMechanismQuery, ({ data }) => {
  const mechanism = data.mechanism;

  return (
    <ElektroMechanism.ModelPage
      object={mechanism}
      title={mechanism.name}
      help={ELEKTRO_HELP.mechanism}
      actions={<ElektroMechanism.Actions object={mechanism} />}
      pageActions={
        <>
          <ElektroMechanism.DetailLink object={mechanism} subroute="simulate" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Activity className="size-4" /> Simulate
          </ElektroMechanism.DetailLink>
          <ElektroMechanism.DetailLink object={mechanism} subroute="compare" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <GitCompare className="size-4" /> Compare
          </ElektroMechanism.DetailLink>
          <ElektroMechanism.ObjectButton alwaysShow object={mechanism} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <MechanismInfoSidebar mechanism={mechanism} />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="MechanismDetail"
    >
      <div className="flex min-w-0 flex-col gap-6 px-3 pb-6 pt-6">
        <header className="flex min-w-0 flex-col gap-1.5">
          <h1 className="break-words text-2xl font-semibold tracking-tight">{mechanism.name}</h1>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs" title={mechanism.hash}>
              {shortHash(mechanism.hash)}
            </span>
          </div>
          {mechanism.description && <p className="text-sm text-muted-foreground">{mechanism.description}</p>}
        </header>

        {/* The stage: the definition set as equations, in the middle of the page. */}
        <section className="flex flex-col items-center gap-6 rounded-xl border border-border/60 px-6 py-10">
          <Equations definition={mechanism.definition} />
          <ElektroMechanism.DetailLink object={mechanism} subroute="simulate" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Activity className="size-4" /> Simulate it
          </ElektroMechanism.DetailLink>
        </section>

        {mechanism.parameters.length > 0 && (
          <HomeSection title="Parameters">
            <Parameters parameters={mechanism.parameters} />
          </HomeSection>
        )}

        {mechanism.states.length + mechanism.exposures.length > 0 && (
          <HomeSection title="States and exposures">
            <div className="flex flex-col gap-2">
              <Chips label="States" names={mechanism.states} />
              <Chips label="Exposures" names={mechanism.exposures} />
            </div>
          </HomeSection>
        )}

        {mechanism.ions.length > 0 && (
          <HomeSection title="Ions">
            <Ions ions={mechanism.ions} />
          </HomeSection>
        )}

        <HomeSection title="Generated NMODL">
          <CodeBlock language="nmodl" content={mechanism.nmodl} />
        </HomeSection>

        {mechanism.sourceMod && (
          <HomeSection title="Source .mod">
            <CodeBlock language="mod" content={mechanism.sourceMod} />
          </HomeSection>
        )}

        <Revisions self={mechanism} />

        {mechanism.neuronModels.length > 0 && (
          <HomeSection title="Pinned by">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
              {mechanism.neuronModels.map((model) => (
                <NeuronModelCard key={model.id} item={model} />
              ))}
            </div>
          </HomeSection>
        )}
      </div>
    </ElektroMechanism.ModelPage>
  );
});

export default MechanismPage;
