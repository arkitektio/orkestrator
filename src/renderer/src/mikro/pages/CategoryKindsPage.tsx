import { useDialog } from "@/core/dialogs/registry";
import { PageLayout } from "@/core/layout/PageLayout";
import { Sidebars } from "@/core/layout/Sidebars";
import { ModuleHomeHeader } from "@/core/layout/ModuleHome";
import { PageAction } from "@/core/ui/page-action";
import { Tabs, TabsList, TabsTrigger } from "@/core/ui/tabs";
import { type LucideIcon, MessageSquare, PlusIcon, Waypoints } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { type EntityKindFilter, type EntityKindOrder, KindCategory, useMikroOpenCommentCountQuery } from "../api/graphql";
import { CATEGORY_HINT } from "../components/entity/categories";
import { useKnowledgeFilters } from "../components/knowledge/filters";
import { CATEGORY_ICON } from "../components/knowledge/icons";
import { kindsMeasured, useMeasured } from "../components/knowledge/measured";
import { EntityKindList } from "../components/lists/KnowledgeLists";
import { KnowledgeNavSidebar } from "../components/sidebars/KnowledgeNavSidebar";
import { PinnedKinds } from "../components/knowledge/PinnedKinds";
import { PinnedProjects } from "../components/knowledge/PinnedProjects";
import { MIKRO_HELP } from "../help";

type CategoryTab = {
  title: string;
  route: string;
  /** What "New …" makes, named in the button. */
  one: string;
  placeholder: string;
  help: ReactNode;
  icon: LucideIcon;
};

/**
 * The Knowledge page's tabs, in the order a sample's story goes: what is measured, what is
 * found in it, what is applied to it. Each is a page of its own (a link, back and forward).
 */
const TABS: Record<KindCategory, CategoryTab> = {
  [KindCategory.Specimen]: {
    title: "Specimens",
    route: "/mikro/specimens",
    one: "Specimen",
    placeholder: "Search specimens…",
    help: MIKRO_HELP.specimens,
    icon: CATEGORY_ICON[KindCategory.Specimen],
  },
  [KindCategory.Structure]: {
    title: "Structures",
    route: "/mikro/structures",
    one: "Structure",
    placeholder: "Search structures…",
    help: MIKRO_HELP.structures,
    icon: CATEGORY_ICON[KindCategory.Structure],
  },
  [KindCategory.Reagent]: {
    title: "Reagents",
    route: "/mikro/reagents",
    one: "Reagent",
    placeholder: "Search reagents…",
    help: MIKRO_HELP.reagents,
    icon: CATEGORY_ICON[KindCategory.Reagent],
  },
};

const ORDER = [KindCategory.Specimen, KindCategory.Structure, KindCategory.Reagent] as const;

/** Into what was said about any of it: the comments page, with how many are open. */
const CommentsLink = () => {
  const { data } = useMikroOpenCommentCountQuery({ fetchPolicy: "cache-and-network" });
  const open = data?.commentCount ?? 0;
  return (
    <Link
      to="/mikro/comments"
      className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <MessageSquare className="h-3.5 w-3.5" />
      Comments
      {open > 0 && <span className="rounded-full bg-primary/15 px-1.5 tabular-nums text-primary">{open} open</span>}
    </Link>
  );
};

/** Where the Knowledge tile lands: the specimens. */
export const KNOWLEDGE_HOME = TABS[KindCategory.Specimen].route;

/**
 * Knowledge: the kinds of things there are, one category per tab. Specimens first (Mouse,
 * Slice, Well), then Structures (Neuron, Nucleus, MAP2) and Reagents (antibodies, dyes). A kind
 * opens on its table of entities. "New …" makes a kind of the tab's category (a reagent through
 * its own dialog, which searches the public databases). The projects and kinds the user
 * pinned come first, on every tab. The sidebar is Knowledge's navigation: every Knowledge
 * page, as mikro's home lists the rest of mikro's.
 */
export const CategoryKindsPage = ({ category }: { category: KindCategory }) => {
  const { openDialog } = useDialog();
  const navigate = useNavigate();
  const tab = TABS[category];
  // Data measures specimens: what is found in them, or applied, never is.
  const measurable = category === KindCategory.Specimen;
  const measured = useMeasured();
  const sorts: Record<string, string> = {
    createdAt: "Date created",
    label: "Name",
    key: "Key",
    entityCount: "How many",
    ...(measurable ? { lastMeasured: "Last measured" } : {}),
  };
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: tab.placeholder,
    sorts,
    defaultSort: "createdAt",
    extra: measurable ? measured.extra : undefined,
  });
  const filters: EntityKindFilter = useMemo(
    () => ({ ...base, ...(measurable ? kindsMeasured(measured.filter) : {}), category: [category] }),
    [base, measurable, measured.filter, category],
  );
  return (
    <PageLayout
      title={tab.title}
      help={tab.help}
      sidebars={
        <Sidebars defaultTab="Pages">
          <Sidebars.Tab label="Pages">
            <KnowledgeNavSidebar />
          </Sidebars.Tab>
        </Sidebars>
      }
      pageActions={
        <PageAction
          alwaysShow
          size="sm"
          icon={<PlusIcon className="h-4 w-4" />}
          onClick={() =>
            category === KindCategory.Reagent
              ? openDialog("createreagent", {}, { size: "medium" })
              : openDialog("createentitykind", { category }, { size: "medium" })
          }
        >
          New {tab.one}
        </PageAction>
      }
    >
      <div className="flex flex-col gap-4 p-3">
        <ModuleHomeHeader
          moduleKey="mikro"
          icon={<Waypoints className="size-4" />}
          title="Knowledge"
          description="What there is: what is measured, what is found in it, and what is applied to it."
        />
        <PinnedProjects />
        <PinnedKinds />
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={category} onValueChange={(next) => navigate(TABS[next as KindCategory].route)}>
            <TabsList>
              {ORDER.map((value) => {
                const Icon = TABS[value].icon;
                return (
                  <TabsTrigger key={value} value={value} className="gap-1.5">
                    <Icon className="h-3.5 w-3.5" />
                    {TABS[value].title}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
          <span className="text-xs text-muted-foreground first-letter:uppercase">{CATEGORY_HINT[category]}</span>
          <CommentsLink />
        </div>
        {bar(measurable && measured.pills)}
        <EntityKindList filters={filters} ordering={ordering as EntityKindOrder[]} />
      </div>
    </PageLayout>
  );
};

export const SpecimensPage = () => <CategoryKindsPage category={KindCategory.Specimen} />;
export const StructuresPage = () => <CategoryKindsPage category={KindCategory.Structure} />;
export const ReagentsPage = () => <CategoryKindsPage category={KindCategory.Reagent} />;
