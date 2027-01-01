import { useEffect } from "react";

import { BlokRenderRefusal, describeProblems, renderBlok } from "@/core/blok/render/renderBlok";
import { smartRegistry } from "@/core/smart/registry";
import { locationPathOf } from "@/core/tabs/tabs";
import { useActiveTabId, useSplit, useTabActions, useTabList } from "@/core/tabs/TabsProvider";
import { useLatestRef } from "@/core/util/hooks/useLatestRef";

import type { McpBridgeRequest, McpContext, McpRect, McpRendering } from "../../../../main/mcp/wire";
import { McpRefusal, describeTabs, planLook, resolveOpen, visibleViews } from "./context";

/**
 * EXPERIMENTAL: the window's half of the MCP server in main
 * (`src/main/mcp/McpService`). Main asks, over `mcp:request`, what is open,
 * what a picture should show, to open a tab, or to draw a blok; this answers from the tab
 * store and the page, or draws a blok out of sight. It shows nothing and does nothing until main asks,
 * and main only asks while the server is switched on (Settings → Experiments).
 *
 * `privatePaths` are the routes this window never describes or pictures; the
 * app names them, core knows no module.
 */

/** Canvases the page shows right now, in CSS pixels, largest first. */
const viewsOnScreen = (): McpRect[] =>
  visibleViews(
    Array.from(document.querySelectorAll("canvas"))
      // A warm tab keeps its canvas mounted but hidden; a blok being drawn for a picture is transparent.
      .filter((canvas) => canvas.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true)
      .map((canvas) => {
        const { x, y, width, height } = canvas.getBoundingClientRect();
        return { x, y, width, height };
      }),
    { width: window.innerWidth, height: window.innerHeight },
  );

const drawBlok = async (args: { source: string; width?: number; demo?: string }): Promise<McpRendering> => {
  const { picture, width, height, problems } = await renderBlok(args);
  const bytes = new Uint8Array(await picture.arrayBuffer());
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return { picture: btoa(binary), width, height, found: describeProblems(problems) };
};

export const McpBridge = ({ privatePaths }: { privatePaths: readonly string[] }) => {
  const tabs = useTabList();
  const activeId = useActiveTabId();
  const split = useSplit();
  const { open } = useTabActions();
  const latest = useLatestRef({ tabs, activeId, split, open, privatePaths });

  useEffect(() => {
    const mcp = window.api?.mcp;
    if (!mcp) return;

    const answer = (request: McpBridgeRequest): unknown | Promise<unknown> => {
      const { tabs, activeId, split, open, privatePaths } = latest.current;
      const described = () =>
        describeTabs(
          // The path is read now: a tab's record keeps its identity while the page navigates.
          tabs.map((tab) => ({ id: tab.id, label: tab.label, path: locationPathOf(tab) })),
          split ? [split.left, split.right] : [activeId],
          activeId,
          smartRegistry.registeredModels(),
          privatePaths,
        );
      switch (request.kind) {
        case "context": {
          const tabInfo = described();
          const pictured = !tabInfo.some((tab) => tab.shown && tab.private);
          return {
            tabs: tabInfo,
            views: pictured ? viewsOnScreen().map(({ width, height }) => ({ width, height })) : [],
          } satisfies McpContext;
        }
        case "look":
          return planLook(request.target, described(), viewsOnScreen());
        case "open": {
          const path = resolveOpen(request.args, (identifier, id) => smartRegistry.buildModelPath(identifier, id));
          open(path);
          return { path };
        }
        case "render":
          return drawBlok(request.args);
      }
    };

    return mcp.onRequest(async (request) => {
      try {
        mcp.respond({ id: request.id, ok: true, result: await answer(request) });
      } catch (error) {
        // A refusal is a sentence written for the model; anything else stays in the console.
        const refused = error instanceof McpRefusal || error instanceof BlokRenderRefusal;
        if (!refused) console.error("[mcp]", error);
        mcp.respond({
          id: request.id,
          ok: false,
          error: refused ? error.message : "Orkestrator could not answer.",
        });
      }
    });
  }, [latest]);

  return null;
};
