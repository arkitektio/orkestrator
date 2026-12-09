// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("use-react-router-breadcrumbs", () => ({
  default: () => [
    { breadcrumb: "Home", match: { pathname: "/" } },
    { breadcrumb: "Storage", match: { pathname: "/mikro/storages" } },
    { breadcrumb: "4", match: { pathname: "/mikro/storages/4" } },
  ],
}));
vi.mock("@/core/modules/host/host", () => ({ installedModules: () => [], useModuleHostVersion: () => 0 }));
vi.mock("@/core/modules/registries", () => ({ moduleNavLinks: () => [] }));

import BreadCrumbs from "./BreadCrumbs";

describe("BreadCrumbs trail", () => {
  it("puts where the object sits between the URL's crumbs and the page, the page named", () => {
    render(
      <MemoryRouter>
        <BreadCrumbs
          labels={{ "4": "Freezer Box" }}
          trail={[
            { to: "/mikro/storages/1", label: "Freezer" },
            { to: "/mikro/storages/2", label: "Rack 3" },
          ]}
        />
      </MemoryRouter>,
    );
    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual(["Home", "Storage", "Freezer", "Rack 3", "Freezer Box"]);
    expect(screen.getByRole("link", { name: "Rack 3" }).getAttribute("href")).toBe("/mikro/storages/2");
  });
});
