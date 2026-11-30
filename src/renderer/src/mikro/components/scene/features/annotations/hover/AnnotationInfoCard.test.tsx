// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const infoQuery = vi.fn();
// Outside a float nothing is staged: every row opens its page.
vi.mock("../../staging/StageToggle", () => ({ useStagingOwner: () => null }));
vi.mock("../../staging/useStaging", () => ({ useStaging: () => ({}) }));
vi.mock("@/mikro/api/graphql", () => ({
  useGetAnnotationInfoQuery: (options: unknown) => infoQuery(options),
  useGetListTableDatasetQuery: () => ({
    data: {
      tableDataset: {
        id: "41",
        name: "Measurements",
        description: null,
        axisNames: ["cell"],
        columns: [
          { id: "c1", name: "area" },
          { id: "c2", name: "mean" },
        ],
      },
    },
  }),
}));
vi.mock("@/core/linkers", () => {
  const link = (kind: string) => ({
    DetailLink: ({ object, children, className }: { object: { id: string }; children: ReactNode; className?: string }) => (
      <a href={`/${kind}/${object.id}`} className={className}>
        {children}
      </a>
    ),
  });
  return {
    MikroAnnotation: link("annotation"),
    MikroArrayLens: link("lens"),
    MikroArrayDataset: link("arraydataset"),
    MikroTableDataset: link("tabledataset"),
    MikroSparseDataset: link("sparsedataset"),
    MikroMeshCollection: link("meshcollection"),
  };
});
vi.mock("@/core/layout/fallbacks/StatusPage", () => ({
  StatusPage: ({ title }: { title: string }) => <div role="alert">{title}</div>,
}));
vi.mock("@/core/layout/fallbacks/statusActions", () => ({ RetryButton: () => null }));

import { AnnotationInfoCard } from "./AnnotationInfoCard";

const annotation = {
  id: "ann:1",
  kind: "RECTANGLE",
  description: null,
  creator: { sub: "7" },
  collection: { id: "col:1", name: "Somata" },
  coordinates: [{ name: "c", value: 1 }],
  derivedLenses: [],
  derivedResidents: [],
  derivedFrom: [],
  derivedAnnotations: [],
};

afterEach(cleanup);

describe("AnnotationInfoCard", () => {
  it("asks for the shape when it mounts, fresh each time", () => {
    infoQuery.mockReturnValue({ data: undefined });
    const { container } = render(<AnnotationInfoCard id="ann:1" />);

    expect(infoQuery).toHaveBeenCalledWith({ variables: { id: "ann:1" }, fetchPolicy: "cache-and-network" });
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
  });

  it("says where it sits, and that nothing was made from it", () => {
    infoQuery.mockReturnValue({ data: { annotation } });
    render(<AnnotationInfoCard id="ann:1" />);

    // The author is the card's header's, not a row here.
    expect(screen.queryByText("Drawn by")).toBeNull();
    // The collection says nothing the scene does not already show.
    expect(screen.queryByText("Somata")).toBeNull();
    expect(screen.getByText("c 1")).toBeTruthy();
    expect(screen.getByText("Nothing made from this shape yet.")).toBeTruthy();
    expect(screen.queryByText("Cut")).toBeNull();
    expect(screen.queryByText("Computed")).toBeNull();
  });

  it("lists the lenses cut to it and the data computed from it, each linked to its page", () => {
    infoQuery.mockReturnValue({
      data: {
        annotation: {
          ...annotation,
          creator: null,
          derivedLenses: [{ __typename: "ArrayLens", id: "12", label: "cells.zarr · y[1:5], x[2:7]", shape: [4, 5] }],
          derivedResidents: [
            { __typename: "ArrayDataset", id: "40", name: "Straightened" },
            { __typename: "TableDataset", id: "41", name: "Measurements" },
            { __typename: "NetworkCollection", id: "42", label: "Skeleton" },
            // A part of a container is never a derivation's child; one that
            // arrives anyway has nothing to show.
            { __typename: "ArrayLens" },
          ],
        },
      },
    });
    render(<AnnotationInfoCard id="ann:1" />);

    // One button-row each, under a one-word caption: little text beyond the names.
    expect(screen.getByText("Cut")).toBeTruthy();
    expect(screen.getByText("Computed")).toBeTruthy();
    // Only the row's ↗ opens the page: the name itself is never the link.
    const href = (text: string) => {
      expect(screen.getByText(text).closest("a")).toBeNull();
      return screen.getByText(text).closest("li")?.querySelector("a")?.getAttribute("href");
    };
    expect(href("cells.zarr · y[1:5], x[2:7]")).toBe("/lens/12");
    expect(screen.queryByText("4 × 5")).toBeNull();
    expect(href("Straightened")).toBe("/arraydataset/40");
    expect(href("Measurements")).toBe("/tabledataset/41");
    // A table's row peeks at it to the right instead of leaving the scene.
    expect(screen.getByText("Measurements").closest("button")?.getAttribute("aria-haspopup")).toBe("dialog");
    // No page of its own: named, not linked.
    expect(href("Skeleton")).toBeUndefined();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    // A click on the table's row peeks at it, and stays in the scene.
    fireEvent.click(screen.getByText("Measurements"));
    expect(screen.getByText(/2 columns · keyed by cell/)).toBeTruthy();
    expect(screen.getByText("area")).toBeTruthy();
    expect(screen.queryByText("Nothing made from this shape yet.")).toBeNull();
  });

  it("lists the shapes made from it and the shapes it was made from", () => {
    infoQuery.mockReturnValue({
      data: {
        annotation: {
          ...annotation,
          derivedAnnotations: [{ id: "ann:3", name: "Smoothed", kind: "PATH" }],
          derivedFrom: [
            { id: "1", relation: "REFINED", reason: null, source: { id: "ann:0", name: "Rough", kind: "PATH" } },
          ],
        },
      },
    });
    render(<AnnotationInfoCard id="ann:1" />);

    // Outside a scene a refined shape only names itself; its ↗ opens it.
    expect(screen.getByText("Smoothed").closest("a")).toBeNull();
    expect(screen.getByText("Smoothed").closest("li")?.querySelector("a")?.getAttribute("href")).toBe("/annotation/ann:3");
    expect(screen.getByText("Refined")).toBeTruthy();
    expect(screen.getByText("Rough").getAttribute("href")).toBe("/annotation/ann:0");
    expect(screen.getByText("refined")).toBeTruthy();
    expect(screen.queryByText("Nothing made from this shape yet.")).toBeNull();
  });

  it("a failed read says so; a failed refresh keeps what it had", () => {
    infoQuery.mockReturnValue({ data: undefined, error: new Error("boom"), refetch: vi.fn() });
    const { unmount } = render(<AnnotationInfoCard id="ann:1" />);
    expect(screen.getByRole("alert").textContent).toBe("Could not read this annotation");
    unmount();

    infoQuery.mockReturnValue({ data: { annotation }, error: new Error("boom"), refetch: vi.fn() });
    render(<AnnotationInfoCard id="ann:1" />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("c 1")).toBeTruthy();
  });
});
