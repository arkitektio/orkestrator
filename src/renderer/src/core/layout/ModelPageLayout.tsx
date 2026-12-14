import { CommandContext } from "@/core/command/CommandContext";
import type { TrailCrumb } from "./BreadCrumbs";
import { ObjectButton } from "@/core/smart/ObjectButton";
import type { RelatedContext } from "@/core/smart/extensions/types";
import { structure } from "@/core/smart/structure";
import { Identifier, Object } from "@/core/types";
import {
  cloneElement,
  isValidElement,
  useMemo,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { flattenChildren, Sidebars } from "./Sidebars";
import { PageLayout } from "./PageLayout";
import { SlotSections, useHasSlotSections } from "./PageSections";

/** Label of the rail tab holding this structure's conversations. */
const CHAT_TAB_LABEL = "Chat";

/** Label of the rail tab holding the threads on this structure, where its service keeps comments. */
const COMMENTS_TAB_LABEL = "Comments";

/**
 * Label of the rail tab holding what is known about this structure: the
 * claims made about it (where a module fills the "knowledge" slot). Comments are no longer here: each
 * service keeps its own, in the "comments" slot's tab.
 */
const KNOWLEDGE_TAB_LABEL = "Knowledge";

/** A `<Sidebars.Tab label="Knowledge">` slot, wherever a page put it. */
const isKnowledgeTab = (child: ReactNode) =>
  isValidElement(child) &&
  child.type === Sidebars.Tab &&
  (child.props as { label?: string }).label === KNOWLEDGE_TAB_LABEL;

/**
 * Most model pages hand in their own rail instead of using the default below,
 * and every model page should be able to talk about what it is showing — so
 * the Chat tab is folded into whatever the page passed:
 *
 * - a `<Sidebars>` rail gets the tab appended (`collectTabs` dedups by label,
 *   so a rail already spelling out its own "Chat" keeps winning);
 * - a bare component as the rail (a handful of pages pass just their
 *   `Knowledge`) is promoted to a two-tab rail, since a tabless rail has
 *   nowhere for the chat to go.
 *
 * Knowledge is drawn only where a module fills the "knowledge" slot for the
 * model (mikro: what data measures, what a shape marks). `X.Knowledge`
 * renders nothing elsewhere, but a page that hand-placed it in a Knowledge
 * tab would still show that tab, empty — so where nothing fills it the tab is
 * dropped here, and a bare rail gets no Knowledge slot at all.
 */
const withChatTab = (
  rail: ReactNode,
  chatTab: ReactNode,
  sidebarKey: string,
  knowledge: boolean,
): ReactNode => {
  if (isValidElement(rail) && rail.type === Sidebars) {
    const element = rail as ReactElement<ComponentProps<typeof Sidebars>>;
    const tabs = knowledge
      ? element.props.children
      : flattenChildren(element.props.children).filter(
          (child) => !isKnowledgeTab(child),
        );
    return cloneElement(
      element,
      {},
      <>
        {tabs}
        {chatTab}
      </>,
    );
  }

  return (
    <Sidebars sidebarKey={sidebarKey}>
      {knowledge && <Sidebars.Tab label={KNOWLEDGE_TAB_LABEL}>{rail}</Sidebars.Tab>}
      {chatTab}
    </Sidebars>
  );
};

export type ModelPageLayoutProps = {
  children: React.ReactNode;
  identifier: Identifier;
  object: Object;
  title?: React.ReactNode;
  sidebars?: React.ReactNode;
  /**
   * Extra `<Sidebars.Tab>` elements appended after the default tabs. A tab
   * whose label matches a default replaces that default's content in place.
   */
  additionalSidebars?: React.ReactNode;
  /** Page-specific help, shown as the rail's last "Help" tab — see PageLayout. */
  help?: React.ReactNode;
  actions?: React.ReactNode;
  pageActions?: React.ReactNode;
  /** A canvas page — see PageLayout's `overlay` prop. */
  overlay?: boolean;
  /** The rail tab to open when nothing valid is remembered. */
  defaultSidebar?: string;
  /**
   * localStorage key for the remembered rail tab. Defaults to the key shared
   * by all model pages; pages with their own tab set (the scene pages and
   * their Layers tab) pass their own so their preference doesn't fight the
   * rest of the app's.
   */
  sidebarKey?: string;
  /**
   * Whether to fold the Chat tab into the rail (default true). A room page IS
   * the conversation, so it opts out rather than offering a chat about a chat.
   */
  chat?: boolean;
  /** What the page also stands for in the ⌘K palette (a container's whole lens). */
  related?: RelatedContext[];
  /**
   * What a crumb reads as in place of its path segment, by segment: an
   * object's name for its id (`{ [agent.id]: agent.name }`). The crumbs come
   * from the URL alone, so a page that knows better says so here.
   */
  crumbs?: Readonly<Record<string, React.ReactNode>>;
  /** Where the object sits, as crumbs before it (see PageLayout). */
  trail?: readonly TrailCrumb[];
  callback?: (object: Object) => void;
};

export const ModelPageLayout = ({
  sidebars,
  additionalSidebars,
  help,
  title,
  children,
  identifier,
  object,
  overlay,
  defaultSidebar,
  sidebarKey,
  actions,
  pageActions,
  chat = true,
  related,
  crumbs,
  trail,
}: ModelPageLayoutProps) => {
  const label = typeof object.label === "string" ? object.label : typeof object.name === "string" ? object.name : undefined;
  const objects = useMemo(
    () => [structure(identifier, object.id, { label })],
    [identifier, object.id, label],
  );
  // The Knowledge tab only where some module says something there: a folder, a
  // scene or a chart is neither measured data nor a shape, and gets none.
  const knowledge = useHasSlotSections(identifier, "knowledge");
  // The two host-drawn sidebars, filled by whichever modules contribute to
  // their slot (kraph: knowledge, alpaka: chat), each behind its own guard.
  // One scrolling column the whole tab tall, so a section can also fill it (an
  // empty state centred in the sidebar) rather than only stack.
  const knowledgeSidebar = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <SlotSections slot="knowledge" identifier={identifier} object={object} />
    </div>
  );

  const chatTab = (
    <Sidebars.Tab label={CHAT_TAB_LABEL} key={CHAT_TAB_LABEL}>
      <SlotSections slot="chat" identifier={identifier} object={object} />
    </Sidebars.Tab>
  );

  // The threads on the object, on any model page whose service keeps comments
  // (the module owning it fills the "comments" slot); no tab where none does.
  const hasComments = useHasSlotSections(identifier, "comments");
  const commentsTab = hasComments ? (
    <Sidebars.Tab label={COMMENTS_TAB_LABEL} key={COMMENTS_TAB_LABEL}>
      {/* No scroll here: a comments section scrolls its threads and keeps its composer at the foot. */}
      <div className="flex min-h-0 flex-1 flex-col">
        <SlotSections slot="comments" identifier={identifier} object={object} />
      </div>
    </Sidebars.Tab>
  ) : null;
  const hostTabs = [commentsTab, chat ? chatTab : null];

  return (
    <PageLayout
      title={title}
      sidebars={sidebars ? withChatTab(sidebars, hostTabs, sidebarKey ?? "DetailModel", knowledge) : (
        <Sidebars
          sidebarKey={sidebarKey ?? "DetailModel"}
          defaultTab={defaultSidebar}
        >
          {knowledge && (
            <Sidebars.Tab label={KNOWLEDGE_TAB_LABEL}>{knowledgeSidebar}</Sidebars.Tab>
          )}
          {additionalSidebars}
          {hostTabs}
        </Sidebars>
      )}
      help={help}
      overlay={overlay}
      crumbs={crumbs}
      trail={trail}
      actions={actions}
      // Other modules' small buttons for this model (the "pagebar" slot) sit
      // beside the page's name, left of its own actions.
      besideTitle={<SlotSections slot="pagebar" identifier={identifier} object={object} />}
      // The menu is the page's way into everything a model can do, so
      // it is pinned: it stays in the row however tight the row gets.
      pageActions={pageActions || <ObjectButton alwaysShow objects={objects} />}
    >
      <CommandContext objects={objects} related={related} />
      {children}
    </PageLayout>
  );
};
