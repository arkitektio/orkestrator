import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { StatusPage } from "@/core/layout/fallbacks/StatusPage";
import { Sidebars } from "@/core/layout/Sidebars";
import { useDialog } from "@/core/dialogs/registry";
import { RekuestAgent } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { useAgentQuery, useMaterializedBlokQuery } from "@/rekuest/api/graphql";
import { LayoutPanelTop, Shuffle } from "lucide-react";
import { useParams } from "react-router-dom";
import { BlokDebugTab, useBlokDebugTab } from "../../components/BlokDebugTab";
import MaterializedBlokById from "../../components/MaterializedBlokById";
import { PinMaterializedBlokAction } from "../../components/PinBlokActions";
import { REKUEST_HELP } from "../../help";
import { useTabGlyph } from "@/core/tabs/useTabGlyph";
import { useRefetchOnRegistration } from "../../hooks/useRefetchOnRegistration";

/** Where one of an agent's panels is shown: a page below the agent's. */
export const agentPanelLink = (agent: string, panel: string) =>
  `${RekuestAgent.linkBuilder(agent)}/panels/${panel}`;

const PanelMissing = () => (
  <StatusPage
    variant="compact"
    icon={LayoutPanelTop}
    title="This panel could not be shown"
    description="It may have been removed, or the agent no longer provides it."
  />
);

/**
 * One of the panels an agent brings to control it, on a page of its own below
 * the agent (`agents/:id/panels/:panel`). The panel is the agent's, so the
 * page offers two things only: pinning it for the viewer, and forking its blok
 * into one of the viewer's own. Nothing here renames, rebinds or deletes the
 * agent's materialization.
 */
const AgentPanelPage = asDetailQueryRoute(useAgentQuery, ({ data }) => {
  const { panel } = useParams<{ panel: string }>();
  const { openDialog } = useDialog();
  // The same query the panel below is read with: answered from the cache.
  const panelQuery = useMaterializedBlokQuery({ variables: { id: panel ?? "" }, skip: !panel });
  const materialized = panelQuery.data?.materializedBlok;
  const blok = materialized?.blok;
  // The panel keeps its id when the agent registers it again with new content (a dev reload):
  // asked again then, and drawn afresh from the new template.
  useRefetchOnRegistration(panel ? data.agent.id : undefined, panelQuery.refetch);
  const panelName = materialized?.name || blok?.name;
  // In debug mode, the panel's blok in a Debug tab, like any blok's page.
  const debug = useBlokDebugTab();
  // The panel's own <logo>, in the tab strip.
  useTabGlyph(materialized?.blok.hasLogo ? { identifier: "@rekuest/materialized_blok", id: materialized.id } : null);

  return (
    <RekuestAgent.ModelPage
      title={panelName ? `${data.agent.name} — ${panelName}` : data.agent.name}
      help={REKUEST_HELP.agent}
      object={data.agent}
      // The breadcrumbs read the names, not the numbers.
      crumbs={{ [data.agent.id]: data.agent.name, ...(panel && panelName ? { [panel]: panelName } : {}) }}
      sidebars={
        debug.enabled ? (
          <Sidebars>
            <Sidebars.Tab label="Debug">
              <BlokDebugTab scope={debug.scope} />
            </Sidebars.Tab>
          </Sidebars>
        ) : undefined
      }
      pageActions={
        <>
          {/* Pinned for the viewer like any materialization: on Home and in the palette. */}
          {materialized && <PinMaterializedBlokAction materializedBlok={materialized} what="panel" />}
          {/* The agent's own panel is remixed into a blok of the viewer's; a custom one is already theirs. */}
          {blok?.provided && panel && (
            <PageAction
              size="sm"
              icon={<Shuffle className="h-4 w-4" />}
              title="Use it in a blok of your own, beside what other agents bring"
              onClick={() => openDialog("remixblok", { materializedBloks: [panel] })}
            >
              Remix…
            </PageAction>
          )}
        </>
      }
    >
      <div className="h-full w-full p-3">
        <BlokDebugTab.Scope scope={debug.scope}>
          <MaterializedBlokById
            key={`${panel}:${blok?.hash ?? ""}`}
            materializedBlokId={panel}
            surfaceId={`agent-panel-${panel}`}
            chrome="none"
            emptyFallback={<PanelMissing />}
            errorFallback={<PanelMissing />}
          />
        </BlokDebugTab.Scope>
      </div>
    </RekuestAgent.ModelPage>
  );
});

export default AgentPanelPage;
