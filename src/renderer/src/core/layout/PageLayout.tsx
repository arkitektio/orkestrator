import { useTabLayout } from "@/core/tabs/TabLayoutContext";
import { useTabPane } from "@/core/tabs/TabPaneContext";
import { PageActionBar } from "./PageActionBar";
import { useTabTitle } from "@/core/tabs/useTabTitle";
import { useEntryScroll } from "@/core/tabs/useEntryScroll";
import { useCopyUniversalLink } from "@/core/tabs/sharing/use-copy-universal-link";
import { useReport } from "@/core/debug/use-report";
import { ChevronDownIcon, PanelRight } from "lucide-react";
import {
  cloneElement,
  isValidElement,
  useCallback,
  useState,
  type ComponentProps,
  type ReactElement,
} from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import BreadCrumbs, { type TrailCrumb } from "./BreadCrumbs";
import { Button } from "../ui/button";
import { ButtonGroup } from "../ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "../ui/dropdown-menu";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "../ui/resizable";
import { HelpSidebar } from "./help";
import { useRegisterPageSidebarToggle } from "./pageSidebarToggle";
import { Sidebars } from "./Sidebars";

export type PageLayoutProps = {
  title: React.ReactNode | undefined;
  children: React.ReactNode;
  /**
   * The page rail. Pages without a rail of their own fall back to a Help tab,
   * so the right-hand panel is never an empty column.
   */
  sidebars?: React.ReactNode;
  /**
   * Page-specific help (a `<PageHelp>` from the module's `help.tsx`). Shown in
   * the fallback Help tab, or folded into the page's own `<Sidebars>` rail as
   * a last "Help" tab.
   */
  help?: React.ReactNode;
  actions?: React.ReactNode;
  pageActions?: React.ReactNode;
  /**
   * Small things that belong with the page's name rather than its actions
   * (a model page's "pagebar" slot): drawn right after the breadcrumbs.
   */
  besideTitle?: React.ReactNode;
  /**
   * What a crumb reads as in place of its path segment, by segment: an
   * object's name for its id (`{ [agent.id]: agent.name }`). The crumbs come
   * from the URL alone, so a page that knows better says so here.
   */
  crumbs?: Readonly<Record<string, React.ReactNode>>;
  /**
   * Where the object sits, as crumbs before the current page (a box's
   * freezer and rack, an entity's parents): never a second trail in the page.
   */
  trail?: readonly TrailCrumb[];
  /**
   * A canvas page: the content is one viewer sized `h-full w-full`, inset
   * from the page edges and never scrolled. The rail is the same as on every
   * other page.
   */
  overlay?: boolean;
};

/** Label of the rail tab holding the page's instructions. */
const HELP_TAB_LABEL = "Help";

/**
 * A page with a rail of its own still gets its instructions: the Help tab is
 * appended to a `<Sidebars>` rail. `collectTabs` dedups by label, so a rail
 * that already places a "Help" tab keeps the tab where it put it and only its
 * content is replaced. A bare component as the rail has no tab bar to add to
 * and is left alone.
 */
const withHelpTab = (rail: React.ReactNode, help: React.ReactNode) => {
  if (!help || !isValidElement(rail) || rail.type !== Sidebars) {
    return rail;
  }
  const element = rail as ReactElement<ComponentProps<typeof Sidebars>>;
  return cloneElement(
    element,
    {},
    <>
      {element.props.children}
      <Sidebars.Tab label={HELP_TAB_LABEL} key={HELP_TAB_LABEL}>
        <HelpSidebar help={help} />
      </Sidebars.Tab>
    </>,
  );
};

export const PageLayout = ({
  sidebars,
  help,
  children,
  actions,
  pageActions,
  besideTitle,
  crumbs,
  trail,
  overlay = false,
  title,
}: PageLayoutProps) => {
  // The tab shows the page's own name ("HeLa s3"), not the path's leaf ("5").
  useTabTitle(title);
  // Back and Forward come back to where the page was scrolled.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEntryScroll(scroller);
  // A split shows two pages at once; the right pane saves its panel sizes
  // under its own key so the two do not overwrite each other's.
  const pane = useTabPane();
  // What the tab was opened with (a tab opened to the side starts without
  // its page sidebar) is the DEFAULT; the URL, once a toggle has written to
  // it, wins — as it always did.
  const layout = useTabLayout();
  const [params, setParams] = useSearchParams({
    sidebar: layout?.sidebar === false ? "false" : "true",
  });
  // The page sidebar's default is read at every render rather than handed to
  // `useSearchParams`, which keeps the defaults it mounted with: a tab already
  // open and then shown to the side (⌘\, "Split with", a swap) has half the
  // width as much as one opened there, and gives up its sidebar the same way.
  const pageSidebarShown = params.has("pageSidebar")
    ? params.get("pageSidebar") == "true"
    : (layout?.pageSidebar ?? pane !== "right");

  const location = useLocation();

  const reportBug = useReport();

  const {
    copy: copyPathToClipboard,
    copyPrivate: copyPrivateToClipboard,
    copyBadge: copyBadgeToClipboard,
    // Menu items: nothing left on screen to show the check.
  } = useCopyUniversalLink(location, { announce: true });

  // Not a `useCallback`: it closed over `location` with an empty dependency
  // array, so it popped out the first pathname the page ever had rather than
  // the one it is showing — a page navigated within its tab opened the wrong
  // window.
  const popOut = () => {
    window.api.openSecondWindow(location.pathname);
  };

  // Both toggles edit a COPY of the current params rather than passing an object
  // literal: `setParams({...})` replaces the whole query string, so toggling a
  // sidebar used to wipe every other param — a page's search, sort, date range
  // and filters all vanished mid-session.
  const setSidebarParam = useCallback(
    (key: "pageSidebar" | "sidebar", value: string) => {
      const next = new URLSearchParams(params);
      next.set(key, value);
      setParams(next);
    },
    [params, setParams],
  );

  const togglePageSidebar = useCallback(() => {
    setSidebarParam("pageSidebar", pageSidebarShown ? "false" : "true");
  }, [pageSidebarShown, setSidebarParam]);
  // The keyboard's way in (⌘. by default, `pageSidebarToggle.tsx`), which only
  // the focused tab's page answers.
  useRegisterPageSidebarToggle(togglePageSidebar);

  const toggleSidebar = useCallback(() => {
    setSidebarParam(
      "sidebar",
      params.get("sidebar") == "true" ? "false" : "true",
    );
  }, [params, setSidebarParam]);

  return (
    <ResizablePanelGroup
      autoSaveId={pane === "right" ? "page:right" : "page"}
      direction="horizontal"
      className="text-sm"
    >
      <ResizablePanel className="h-full w-full" defaultSize={80} id="page" order={1}>
        <div
          className="h-full w-full flex flex-col relative overflow-hidden bg-radial-[at_100%_100%] from-background to-backgroundpaired"
        >
          {/* `min-h-16 shrink-0` pins the row to exactly 4rem. Without an
              explicit min-height the item's `min-height: auto` lets tall
              content (a breadcrumb trail wrapping to a second line) grow the
              row, and `items-center` then pushes the breadcrumbs down — model
              pages ended up a couple of pixels lower than list pages. */}
          <div className="h-16 min-h-16 shrink-0 flex-row flex justify-between border-border px-2 py-1 items-center">
            {/* `min-w-0` lets this actually shrink below its content width so
                the trail truncates instead of wrapping. */}
            <div className="p-2 flex-grow min-w-[10rem] flex flex-row items-center gap-2 truncate">
              <div className="flex-shrink min-w-0 truncate">
                <BreadCrumbs labels={crumbs} trail={trail} />
              </div>
              {besideTitle && <div className="flex shrink-0 items-center gap-1">{besideTitle}</div>}
            </div>
            {/* `min-w-0 shrink`: the trail keeps a floor and this side gives
                way first, collapsing its actions into the burger from the
                right; only the sidebar toggles are never hidden. */}
            <div className="min-w-0 shrink text-foreground flex flex-row gap-1 items-center max-w-3xl">
              <PageActionBar className="justify-end">
                {actions}
                {pageActions}
              </PageActionBar>

              <ButtonGroup className="flex-initial shrink-0">
                <Button variant="ghost" onClick={togglePageSidebar} className="!pl-2 !pr-2 my-auto"><PanelRight /></Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="!pl-2 !pr-2">
                      <ChevronDownIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="[--radius:1rem]">
                    <DropdownMenuItem onSelect={togglePageSidebar}>
                      {pageSidebarShown ? "Hide" : "Show"} Page
                      Sidebar
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={toggleSidebar}>
                      {params.get("sidebar") == "true" ? "Hide" : "Show"} Sidebar
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={copyPathToClipboard}>
                      Share Universal Link
                    </DropdownMenuItem>
                    {/* The same page, with the deployment and organization
                        hashed away — for pasting somewhere public. */}
                    <DropdownMenuItem onSelect={copyPrivateToClipboard}>
                      Copy Private Link
                    </DropdownMenuItem>
                    {/* The same link as the README badge markdown. */}
                    <DropdownMenuItem onSelect={copyBadgeToClipboard}>
                      Copy as Badge
                    </DropdownMenuItem>

                    <DropdownMenuItem onSelect={popOut}> Popout</DropdownMenuItem>
                    <DropdownMenuItem onSelect={reportBug}> Report Bug</DropdownMenuItem>

                  </DropdownMenuContent>
                </DropdownMenu>
              </ButtonGroup>

            </div>
          </div>

          {/* An overlay page paints its own canvas and sizes it
              `h-full w-full`. Padding on the scroll container made that canvas
              1.5rem taller and wider than its box, so the inset is an
              absolutely placed box instead: its padded content box is a
              definite size, and the canvas fills exactly that. */}
          {overlay ? (
            <div className="relative flex-grow min-h-0 @container">
              <div className="absolute inset-0 flex flex-col px-3 pb-3">{children}</div>
            </div>
          ) : (
            <div
              ref={setScroller}
              className="flex-grow @container flex flex-col overflow-y-auto p-3"
              // Drag-to-select starts on the page's empty background
              // (`core/dnd/selection/marqueeStart.ts`). Overlay pages paint
              // their own canvas and are no region.
              data-enableselect="true"
            >
              {children}
            </div>
          )}
        </div>
      </ResizablePanel>
      {pageSidebarShown && (
        <>
          <ResizableHandle />
          <ResizablePanel
            minSize={10}
            maxSize={80}
            defaultSize={20}
            order={2}
            // A token of its own (`--page-rail`, index.css): darker than
            // the page in light mode, lifted off the black in dark mode,
            // tuned without touching `--muted` everywhere else. The brand
            // washes in, ever so slightly, from the lower right corner.
            className="bg-page-rail bg-[linear-gradient(to_top_left,var(--page-rail-glow),transparent_75%)]"
            id="sidebar"

          >
            {withHelpTab(sidebars, help) || (
              <Sidebars sidebarKey="HelpSidebar">
                <Sidebars.Tab label={HELP_TAB_LABEL}>
                  <HelpSidebar help={help} />
                </Sidebars.Tab>
              </Sidebars>
            )}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
};
