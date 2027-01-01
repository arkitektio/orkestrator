// @vitest-environment jsdom
import * as React from "react";
import { act, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { parseBsx } from "@arkitektio/bsx/bsx/index";
import { installAppBlokCatalog } from "@/core/blok/testing";
import type { MaterializedBlokFragment } from "../api/graphql";
import { MaterializedBlokEmbed } from "./MaterializedBlokEmbed";

installAppBlokCatalog();
// Without one the embed counts as on screen, and runs.
vi.stubGlobal("IntersectionObserver", undefined);

vi.mock("@/rekuest/components/useBlokViewer", () => ({ useBlokViewer: () => null }));
vi.mock("@/rekuest/components/useBlokPersistence", () => ({ useBlokPersistence: () => null, useBlokComponentStore: () => null }));
vi.mock("@/core/modules/hooks/useServiceReads", () => ({ useServiceReads: () => ({}) }));
vi.mock("@/rekuest/hooks/useAssign", () => ({ useAssign: () => ({ assign: vi.fn() }) }));
vi.mock("@/rekuest/hooks/useLiveBlok", () => ({ useLiveBlok: () => null }));
vi.mock("@/rekuest/scene/RekuestSceneHost", () => ({ RekuestSceneHost: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/rekuest/scene/RekuestAssetHost", () => ({ RekuestAssetHost: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("./BlokServices", () => ({
  BlokServiceChips: () => null,
  BlokServicesGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  blokServicesOf: () => [],
}));

const drawn = (blok: string, body: string) =>
  ({
    id: "5",
    name: "scan",
    args: {},
    agentMappings: [],
    blok: {
      id: blok,
      name: "scan",
      args: [],
      returns: [],
      componentTree: [parseBsx(`<Blok kind="task" context="panel">${body}</Blok>`).tree],
      resolvedLocals: [],
      dependencies: [],
    },
  }) as unknown as MaterializedBlokFragment;

it("keeps the last drawing when a live blok is redrawn with a component nobody knows", async () => {
  const embed = (materialized: MaterializedBlokFragment) => (
    <MemoryRouter>
      <MaterializedBlokEmbed materialized={materialized} live />
    </MemoryRouter>
  );
  const frame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  const view = render(embed(drawn("1", '<Text text="First" />')));
  await frame();

  view.rerender(embed(drawn("2", "<NoSuchThing />")));
  await frame();
  expect(view.container.textContent).toContain("First");
  expect(view.container.textContent).toContain("newest version cannot be drawn");

  view.rerender(embed(drawn("3", '<Text text="Third" />')));
  await frame();
  expect(view.container.textContent).toContain("Third");
  expect(view.container.textContent).not.toContain("cannot be drawn");
});
