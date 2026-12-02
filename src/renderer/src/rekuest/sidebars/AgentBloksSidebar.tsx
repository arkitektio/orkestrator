import { useDialog } from "@/core/dialogs/registry";
import { RekuestAction, RekuestMaterializedBlok } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Skeleton } from "@/core/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { cn } from "@/core/util/utils";
import {
  ActionBlokPhase,
  AgentOwnBlokFragment,
  ComponentContext,
  useAgentActionBloksQuery,
  useAgentBloksQuery,
} from "@/rekuest/api/graphql";
import { Shuffle } from "lucide-react";
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BlokLogo } from "../components/logo/BlokLogo";
import { OwnBlokLogo } from "../components/logo/OwnBlokLogo";
import { RemixLink } from "../components/RemixLink";
import { agentPanelLink } from "../pages/agent/AgentPanelPage";

type Source = "all" | "agent" | "actions";

type ActionBlokRow = {
  id: string;
  action: { id: string; name: string };
  phase: ActionBlokPhase;
  blok: { id: string; name: string; description?: string | null; context: ComponentContext; hash: string; hasLogo: boolean };
};

const PHASE_LINE: Record<ActionBlokPhase, string> = {
  [ActionBlokPhase.Assign]: "shown when you run it",
  [ActionBlokPhase.Run]: "shown with its runs",
};

const SectionHeading = ({ children, count }: { children: React.ReactNode; count: number }) => (
  <h3 className="mb-1 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
    {children}
    <span className="rounded-full bg-muted px-1.5 text-[10px] font-medium tabular-nums">{count}</span>
  </h3>
);

/** One panel or scene the agent brings: open it, remix it, and where it was remixed. */
const OwnBlokRow = ({ agent, item }: { agent: string; item: AgentOwnBlokFragment }) => {
  const { openDialog } = useDialog();
  const to =
    item.blok.context === ComponentContext.Panel
      ? agentPanelLink(agent, item.id)
      : RekuestMaterializedBlok.linkBuilder(item.id);
  return (
    <li className="group rounded-md px-1 py-1 hover:bg-muted/40">
      <div className="flex items-center gap-2">
        <OwnBlokLogo blok={item.blok} className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Link to={to} className="min-w-0 flex-1 truncate text-sm hover:text-primary" title={item.description ?? item.blok.description ?? undefined}>
          {item.name || item.blok.name}
        </Link>
        {item.isDefault && <span className="shrink-0 text-[10px] text-muted-foreground">default</span>}
        <Button
          variant="ghost"
          size="sm"
          className="h-6 shrink-0 gap-1 px-1.5 text-xs opacity-60 group-hover:opacity-100"
          title="Use it in a blok of your own, beside what other agents bring"
          onClick={() => openDialog("remixblok", { materializedBloks: [item.id] })}
        >
          <Shuffle className="h-3 w-3" />
          Remix
        </Button>
      </div>
      {item.remixes.length > 0 && (
        <div className="ml-6 mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>Remixed in</span>
          {item.remixes.map((remix) => (
            <RemixLink key={remix.id} remix={remix} className="truncate text-foreground/80 hover:text-primary" />
          ))}
        </div>
      )}
    </li>
  );
};

/** A panel or scene one of the agent's actions brings; it is the action's, so it is opened there. */
const ActionBlokRowView = ({ item }: { item: ActionBlokRow }) => (
  <li className="rounded-md px-1 py-1 hover:bg-muted/40">
    <div className="flex items-center gap-2">
      <OwnBlokLogo blok={item.blok} className="h-4 w-4 shrink-0 text-muted-foreground" />
      <RekuestAction.DetailLink object={item.action} className="min-w-0 flex-1 truncate text-sm">
        {item.blok.name}
      </RekuestAction.DetailLink>
    </div>
    <div className="ml-6 truncate text-xs text-muted-foreground">
      {item.action.name} · {PHASE_LINE[item.phase]}
    </div>
  </li>
);

/**
 * What an agent brings with it: the logos, panels and scenes its app declares
 * (its own, kept in step with its registrations, so never deleted by hand) and
 * those its actions bring. A panel or scene is remixed into a blok of your own,
 * which can draw several agents at once; those are listed last.
 */
export const AgentBloksSidebar = ({ agent }: { agent: string }) => {
  const [source, setSource] = useState<Source>("all");
  const own = useAgentBloksQuery({ variables: { agent }, fetchPolicy: "cache-and-network" });
  const actions = useAgentActionBloksQuery({ variables: { agent } });

  const sections = useMemo(() => {
    const ownBloks = own.data?.own ?? [];
    const byContext = (context: ComponentContext) => ownBloks.filter((item) => item.blok.context === context);
    const implementations = actions.data?.agent.implementations ?? [];
    const actionLogos = implementations.flatMap((implementation) =>
      implementation.action.logo ? [{ action: implementation.action, logo: implementation.action.logo }] : [],
    );
    const actionBloks = (context: ComponentContext): ActionBlokRow[] =>
      implementations.flatMap((implementation) =>
        implementation.action.bloks
          .filter((each) => each.context === context)
          .map((each) => ({ ...each, action: implementation.action })),
      );
    return {
      logos: { own: byContext(ComponentContext.Logo), actions: actionLogos },
      panels: { own: byContext(ComponentContext.Panel), actions: actionBloks(ComponentContext.Panel) },
      scenes: { own: byContext(ComponentContext.Scene), actions: actionBloks(ComponentContext.Scene) },
    };
  }, [own.data, actions.data]);

  const showAgent = source !== "actions";
  const showActions = source !== "agent";
  const custom = own.data?.custom ?? [];

  if (!own.data && own.loading) {
    return (
      <div className="flex flex-col gap-2 p-3">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-2/3" />
      </div>
    );
  }

  const logoCount =
    (showAgent ? sections.logos.own.length : 0) + (showActions ? sections.logos.actions.length : 0);
  const count = (group: { own: unknown[]; actions: unknown[] }) =>
    (showAgent ? group.own.length : 0) + (showActions ? group.actions.length : 0);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-3">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        className="justify-start"
        value={source}
        onValueChange={(value) => value && setSource(value as Source)}
      >
        <ToggleGroupItem value="all">All</ToggleGroupItem>
        <ToggleGroupItem value="agent">Agent</ToggleGroupItem>
        <ToggleGroupItem value="actions">Actions</ToggleGroupItem>
      </ToggleGroup>

      {logoCount > 0 && (
        <section>
          <SectionHeading count={logoCount}>Logos</SectionHeading>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5">
            {showAgent &&
              sections.logos.own.map((item) => (
                <RekuestMaterializedBlok.DetailLink
                  key={item.id}
                  object={item}
                  className="flex flex-col items-center gap-1 rounded-md border border-border/50 bg-muted/20 p-2 text-center hover:border-primary/30"
                  title={item.name || item.blok.name}
                >
                  <BlokLogo blok={item.blok} className="h-7 w-7" />
                  <span className="w-full truncate text-[10px] text-muted-foreground">Agent</span>
                </RekuestMaterializedBlok.DetailLink>
              ))}
            {showActions &&
              sections.logos.actions.map(({ action, logo }) => (
                <RekuestAction.DetailLink
                  key={action.id}
                  object={action}
                  className="flex flex-col items-center gap-1 rounded-md border border-border/50 bg-muted/20 p-2 text-center hover:border-primary/30"
                  title={action.name}
                >
                  <BlokLogo blok={logo} className="h-7 w-7" />
                  <span className="w-full truncate text-[10px] text-muted-foreground">{action.name}</span>
                </RekuestAction.DetailLink>
              ))}
          </div>
        </section>
      )}

      {(
        [
          ["Panels", sections.panels],
          ["Scenes", sections.scenes],
        ] as const
      ).map(([title, group]) =>
        count(group) > 0 ? (
          <section key={title}>
            <SectionHeading count={count(group)}>{title}</SectionHeading>
            <ul className="flex flex-col">
              {showAgent && group.own.map((item) => <OwnBlokRow key={item.id} agent={agent} item={item} />)}
              {showActions && group.actions.map((item) => <ActionBlokRowView key={item.id} item={item} />)}
            </ul>
          </section>
        ) : null,
      )}

      {logoCount === 0 && count(sections.panels) === 0 && count(sections.scenes) === 0 && (
        <p className="px-1 text-xs text-muted-foreground">
          {source === "actions"
            ? "Its actions bring no logos, panels or scenes."
            : source === "agent"
              ? "It brings no logo, panel or scene of its own."
              : "It brings no logos, panels or scenes."}
        </p>
      )}

      {custom.length > 0 && (
        <section>
          <SectionHeading count={custom.length}>Your bloks on it</SectionHeading>
          <ul className="flex flex-col">
            {custom.map((item) => (
              <li key={item.id} className="rounded-md px-1 py-1 hover:bg-muted/40">
                <RekuestMaterializedBlok.DetailLink object={item} className="flex items-center gap-2 text-sm">
                  <OwnBlokLogo blok={item.blok} className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{item.name || item.blok.name}</span>
                  {item.agentMappings.length > 1 && (
                    <span className={cn("shrink-0 text-[10px] text-muted-foreground")}>
                      {item.agentMappings.length} agents
                    </span>
                  )}
                </RekuestMaterializedBlok.DetailLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default AgentBloksSidebar;
