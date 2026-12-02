import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { registry } from "@/core/smart/localactions/registry";
import { Sidebars } from "@/core/layout/Sidebars";
import { LocalActionButton } from "@/core/ui/localactionbutton";
import { PageAction } from "@/core/ui/page-action";
import {
  RekuestAgent,
  RekuestBlok,
  RekuestMaterializedBlok,
} from "@/core/linkers";
import { cn } from "@/core/util/utils";
import MaterializedBlokRenderer from "@/rekuest/components/MaterializedBlokRenderer";
import { BlokArgsForm } from "@/rekuest/components/BlokArgsForm";
import { BlokDebugTab, useBlokDebugTab } from "@/rekuest/components/BlokDebugTab";
import { ArgPortRows, SignatureColumn } from "@/rekuest/components/action/ActionSignature";
import {
  BLOK_ARGS_PARAM,
  blokArgsSearch,
  missingBlokArgs,
  readBlokArgs,
  type BlokArgs,
} from "@/rekuest/components/blokArgs";
import { BlokTravelProvider } from "@/rekuest/travel/context";
import { TravelBar } from "@/rekuest/travel/TravelBar";
import { BlokRunHostProvider } from "@arkitektio/bsx/renderer/bloks/run/index";
import { treeHolds } from "@/rekuest/run/ActionBlokRenderer";
import { useBlokTravel } from "@/rekuest/travel/useBlokTravel";
import { History, SlidersHorizontal } from "lucide-react";
import { PinMaterializedBlokAction } from "../components/PinBlokActions";
import { useCallback, useMemo } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { MaterializedBlokFragment, useMaterializedBlokQuery } from "../api/graphql";
import { REKUEST_HELP } from "../help";
import { RemixesSidebar } from "../sidebars/RemixesSidebar";
import { useTabGlyph } from "@/core/tabs/useTabGlyph";

const BindingsSidebar = ({ materializedBlok }: { materializedBlok: MaterializedBlokFragment }) => (
  <div className="flex flex-col gap-4 p-3 text-sm">
    <div className="flex flex-col gap-1">
      <div className="text-xs text-muted-foreground">Source</div>
      <RekuestBlok.DetailLink object={materializedBlok.blok} className="font-medium">
        {materializedBlok.blok.name}
      </RekuestBlok.DetailLink>
      {materializedBlok.blok.description && (
        <p className="text-xs text-muted-foreground">{materializedBlok.blok.description}</p>
      )}
    </div>

    {materializedBlok.blok.args.length > 0 && (
      <SignatureColumn title="Opened for">
        <ArgPortRows ports={materializedBlok.blok.args} />
      </SignatureColumn>
    )}

    {materializedBlok.declaredBy && (
      <div className="flex flex-col gap-1">
        <div className="text-xs text-muted-foreground">Belongs to</div>
        <RekuestAgent.DetailLink object={materializedBlok.declaredBy} className="font-medium">
          {materializedBlok.declaredBy.name || materializedBlok.declaredBy.id}
        </RekuestAgent.DetailLink>
        <p className="text-xs text-muted-foreground">
          It comes with the agent, which keeps it in step with its registrations. Remix it to use it in a blok of your own.
        </p>
      </div>
    )}

    {materializedBlok.agentMappings.length > 0 && (
      <div className="flex flex-col gap-1">
        <div className="text-xs text-muted-foreground">Runs on</div>
        {materializedBlok.agentMappings.map((mapping) => (
          <div key={mapping.key} className="flex items-center gap-2 py-1">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                mapping.agent.connected ? "bg-success" : "bg-muted-foreground/40",
              )}
              title={mapping.agent.connected ? "Connected" : "Offline"}
            />
            <RekuestAgent.DetailLink object={mapping.agent} className="truncate">
              {mapping.agent.name || mapping.agent.id}
            </RekuestAgent.DetailLink>
            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
              {mapping.key}
            </span>
          </div>
        ))}
      </div>
    )}

    {materializedBlok.unboundDependencies.length > 0 && (
      <div className="flex flex-col gap-1">
        <div className="text-xs text-muted-foreground">Not bound</div>
        {materializedBlok.unboundDependencies.map((key) => (
          <div key={key} className="flex items-center gap-2 py-1 text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full border border-muted-foreground/60" />
            <span className="font-mono text-xs">{key}</span>
            <span className="ml-auto text-xs">its controls are grayed out</span>
          </div>
        ))}
      </div>
    )}
  </div>
);

/**
 * What the blok is opened for lives in the link (`?args=`): "Open in…" writes
 * it, a reload keeps it, and Back and Forward find it again. What the tree
 * picks (a picker bound to `args.<key>`) is a new entry, so the history steps
 * back through items; the args form and Reinstantiate REPLACE the entry they
 * are on (`replace`), so Back from a blok never lands on its form again, it
 * leaves the blok.
 */
const useBlokArgs = () => {
  const [search, setSearch] = useSearchParams();
  const args = useMemo(() => readBlokArgs(search), [search]);
  // Only `args`: whatever else the page keeps in its search string stays.
  const setArgs = useCallback(
    (next: BlokArgs, options?: { replace?: boolean; state?: unknown }) =>
      setSearch((previous) => {
        const merged = new URLSearchParams(previous);
        const value = new URLSearchParams(blokArgsSearch(next)).get(BLOK_ARGS_PARAM);
        if (value === null) merged.delete(BLOK_ARGS_PARAM);
        else merged.set(BLOK_ARGS_PARAM, value);
        return merged;
      }, options),
    [setSearch],
  );
  return [args, setArgs] as const;
};

export const MaterializedBlokPage = asDetailQueryRoute(useMaterializedBlokQuery, ({ data }) => {
  const materializedBlok = data.materializedBlok;
  const self = useMemo(
    () => ({ left: [{ identifier: "@rekuest/materialized_blok", id: materializedBlok.id }], isCommand: false }),
    [materializedBlok.id],
  );
  const travel = useBlokTravel();
  const { openDialog } = useDialog();
  const [args, setArgs] = useBlokArgs();
  const debug = useBlokDebugTab();
  // Its blok's own <logo>, in the tab strip.
  useTabGlyph(materializedBlok.blok.hasLogo ? { identifier: "@rekuest/materialized_blok", id: materializedBlok.id } : null);
  const ports = materializedBlok.blok.args;
  // Reinstantiating is the entry's own state, so Back and Forward show what
  // each entry showed: the args the reset cleared ride along, for Cancel.
  const location = useLocation();
  const resetFrom = (location.state as { blokReset?: BlokArgs } | null)?.blokReset;
  // Asked for on the way in (the link holds no args), and again after
  // Reinstantiate; between those changing the item is the tree's to do.
  const asking = resetFrom !== undefined || missingBlokArgs(ports, args).length > 0;
  // Opening from the form takes the form's place in the history.
  const openFor = useCallback((next: BlokArgs) => setArgs(next, { replace: true }), [setArgs]);
  // Starts over: the args are gone from the link, and with the entry what the
  // blok kept for it (its locals, its scroll).
  const reinstantiate = useCallback(
    () => setArgs({}, { replace: true, state: { blokReset: args } }),
    [args, setArgs],
  );
  const cancelReset =
    resetFrom && missingBlokArgs(ports, resetFrom).length === 0
      ? () => setArgs(resetFrom, { replace: true })
      : undefined;
  const agentNames = useMemo(
    () =>
      new Map(
        materializedBlok.agentMappings.map((mapping) => [
          mapping.agent.id,
          mapping.agent.name || mapping.key,
        ]),
      ),
    [materializedBlok.agentMappings],
  );

  // `<timeline />` in the blok's own tree is where its history bar goes; the History button still opens it.
  const shownTree = (materializedBlok.revision ?? materializedBlok.blok).componentTree;
  const placesTimeline = useMemo(() => treeHolds(shownTree, "timeline"), [shownTree]);
  const partsHost = useMemo(
    () => ({
      agentsFor: () => [],
      renderAsk: () => null,
      renderTimeline: () => (travel.open ? <TravelBar travel={travel} names={agentNames} revisions /> : null),
    }),
    [agentNames, travel],
  );

  return (
    <RekuestMaterializedBlok.ModelPage
      title={materializedBlok.name || materializedBlok.blok.name || materializedBlok.id}
      help={REKUEST_HELP.materializedBlok}
      object={materializedBlok}
      pageActions={(
        <>
          <PinMaterializedBlokAction materializedBlok={materializedBlok} />
          <LocalActionButton name={"rekuest-edit-materialized-blok" as keyof typeof registry} state={self} />
          <LocalActionButton name={"rekuest-export-materialized-blok" as keyof typeof registry} state={self} />
          <PageAction
            size="sm"
            variant={travel.open ? "secondary" : "outline"}
            onClick={travel.toggle}
            title={travel.open ? "Back to live, and hide the history bar" : "Show this blok as it was at an earlier time"}
          >
            <History className="h-4 w-4" />
            History
          </PageAction>
          {ports.length > 0 && (
            <PageAction
              size="sm"
              variant={asking ? "secondary" : "outline"}
              onClick={reinstantiate}
              disabled={asking}
              title="Start over: choose again what this blok is opened for"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Reinstantiate
            </PageAction>
          )}
          {materializedBlok.revision && (
            <PageAction
              size="sm"
              variant={materializedBlok.pinnedRevision ? "secondary" : "outline"}
              onClick={() => openDialog("pinrevision", { id: materializedBlok.id })}
              title={
                materializedBlok.pinnedRevision
                  ? "It stays at this revision. Choose another, or follow the latest again."
                  : "It follows its latest revision. Keep it at one instead."
              }
            >
              <History className="h-4 w-4" />
              {materializedBlok.pinnedRevision
                ? `Held at rev ${materializedBlok.pinnedRevision.number}`
                : `Rev ${materializedBlok.revision.number} · latest`}
            </PageAction>
          )}
          {materializedBlok.declaredBy ? (
            // An agent's own: it goes with its agent, so it is remixed, never deleted or reinstalled.
            <LocalActionButton name={"rekuest-remix-bloks" as keyof typeof registry} state={self} />
          ) : (
            <>
              <LocalActionButton name={"rekuest-rematerialize-blok" as keyof typeof registry} state={self} />
              <LocalActionButton name={"rekuest-delete-materialized-blok" as keyof typeof registry} state={self} />
            </>
          )}
        </>
      )}
      sidebars={
        <Sidebars>
          <Sidebars.Tab label="Bindings">
            <BindingsSidebar materializedBlok={materializedBlok} />
          </Sidebars.Tab>
          {(materializedBlok.remixes.length > 0 || materializedBlok.blok.remixedFrom.length > 0) && (
            <Sidebars.Tab label="Remixes">
              <RemixesSidebar materializedBlok={materializedBlok} />
            </Sidebars.Tab>
          )}
          {debug.enabled && (
            <Sidebars.Tab label="Debug">
              <BlokDebugTab scope={debug.scope} />
            </Sidebars.Tab>
          )}
        </Sidebars>
      }
    >
      <div className="flex h-full w-full flex-col">
        <div className="blok-plain min-h-0 flex-1">
          {/* Around the renderer, not in it: the cards a scene opens are bloks of their own and follow the same clock. */}
          {asking ? (
            <BlokArgsForm
              name={materializedBlok.name || materializedBlok.blok.name}
              ports={ports}
              args={args}
              onOpen={openFor}
              onCancel={cancelReset}
            />
          ) : (
            <BlokTravelProvider source={travel.source}>
              <BlokRunHostProvider value={partsHost}>
               <BlokDebugTab.Scope scope={debug.scope}>
                <MaterializedBlokRenderer
                  key={materializedBlok.id}
                  materializedBlok={materializedBlok}
                  surfaceId={materializedBlok.id}
                  chrome="minimal"
                  args={args}
                  onArgsChange={setArgs}
                  debugLabel={materializedBlok.name || materializedBlok.blok.name || undefined}
                />
               </BlokDebugTab.Scope>
              </BlokRunHostProvider>
            </BlokTravelProvider>
          )}
        </div>
        {/* A blok that places the bar itself (`<timeline />`) has it there. */}
        {travel.open && !placesTimeline && <TravelBar travel={travel} names={agentNames} revisions className="mt-2 shrink-0" />}
      </div>
    </RekuestMaterializedBlok.ModelPage>
  );
});

export default MaterializedBlokPage;
