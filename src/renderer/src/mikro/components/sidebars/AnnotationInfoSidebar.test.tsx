// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const values: { scalarDatasets: unknown[] } = { scalarDatasets: [] };
vi.mock("@/mikro/api/graphql", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/mikro/api/graphql")>()),
  useGetSubjectValuesQuery: () => ({ data: values }),
}));

vi.mock("@/core/linkers", () => {
  const Link = ({ children }: { children?: ReactNode }) => <a>{children}</a>;
  return {
    MikroAnnotation: { DetailLink: Link },
    MikroCoordinateSystem: { DetailLink: Link },
    MikroScene: { DetailLink: Link },
  };
});
vi.mock("../../linkers", () => ({
  lensSmart: (typename: string) => ({
    DetailLink: ({ children }: { children?: ReactNode }) => <a data-lens={typename}>{children}</a>,
  }),
}));
vi.mock("@/core/smart/display/StructureDisplay", () => ({
  StructureDisplay: ({ identifier, id }: { identifier: string; id: string }) => <span>{`${identifier}:${id}`}</span>,
}));
vi.mock("@/core/dialogs/registry", () => ({ useDialog: () => ({ openDialog: vi.fn() }) }));
vi.mock("../annotations/AnnotationGlyph", () => ({ AnnotationGlyph: () => null }));
vi.mock("../lineage/LineageLink", () => ({ LineageLink: () => null }));
vi.mock("../coordinates/residents", () => ({ residentLabel: () => "resident" }));

import { Origin, type GetAnnotationQuery } from "@/mikro/api/graphql";
import { AnnotationInfoSidebar } from "./AnnotationInfoSidebar";

type PageAnnotation = GetAnnotationQuery["annotation"];

const lens = (id: string, title: string, origin: string, detail = "") => ({
  __typename: "ArrayLens" as const,
  id,
  title,
  origin,
  detail,
});

const annotation = (over: Partial<PageAnnotation> = {}): PageAnnotation =>
  ({
    id: "a1",
    name: "neurite 4",
    kind: "PATH",
    description: null,
    coordinates: [],
    intrinsicBbox: null,
    coordinateSystem: null,
    createdWithTransforms: 0,
    collection: { id: "c1", name: "traces", description: null, scene: null },
    creator: { sub: "ada" },
    assigner: null,
    creatorClient: null,
    createdThrough: null,
    createdAt: null,
    origin: Origin.Judged,
    judgedSources: [],
    derivedFrom: [],
    derivedAnnotations: [],
    ...over,
  }) as unknown as PageAnnotation;

const section = () => screen.getByTestId("annotation-judgement");

describe("AnnotationInfoSidebar: how a shape was judged", () => {
  afterEach(() => {
    cleanup();
    values.scalarDatasets = [];
  });

  it("splits the layer the shape was traced on from what was merely on screen", () => {
    render(
      <AnnotationInfoSidebar
        annotation={annotation({
          judgedSources: [
            { id: "s1", role: "visible", lens: lens("l1", "DAPI", "brain.zarr") },
            { id: "s2", role: "traced_on", lens: lens("l2", "GFP", "brain.zarr", "y[0:32]") },
            { id: "s3", role: "something_else", lens: lens("l3", "brain.zarr", "brain.zarr") },
          ],
        } as never)}
      />,
    );

    const lines = within(section()).getAllByText(/Traced on|Also on screen|Looking at/).map((node) => node.textContent);
    expect(lines).toEqual(["Traced on", "Also on screen", "Looking at"]);
    expect(within(section()).getByText("GFP").nextSibling).toHaveTextContent("brain.zarr · y[0:32]");
    // A whole lens is called by its container: saying it twice says nothing.
    expect(within(section()).getByText("brain.zarr", { selector: "span.text-sm" }).nextSibling).toHaveTextContent("whole");
  });

  it("names who drew it, and the asker only when someone else asked", () => {
    const { rerender } = render(<AnnotationInfoSidebar annotation={annotation({ assigner: { sub: "ada" } } as never)} />);
    expect(within(section()).getByText("Judged")).toBeInTheDocument();
    expect(within(section()).getByText("@lok/user:ada")).toBeInTheDocument();
    expect(within(section()).queryByText("Asked by")).toBeNull();

    rerender(<AnnotationInfoSidebar annotation={annotation({ assigner: { sub: "grace" } } as never)} />);
    expect(within(section()).getByText("@lok/user:grace")).toBeInTheDocument();
  });

  it("calls a function's shape computed and points at its task", () => {
    render(
      <AnnotationInfoSidebar
        annotation={annotation({ origin: Origin.Computed, creator: null, createdThrough: { id: "t", taskId: "task-9" } } as never)}
      />,
    );
    expect(within(section()).getByText("Computed")).toBeInTheDocument();
    expect(within(section()).getByText("@rekuest/task:task-9")).toBeInTheDocument();
  });

  it("says who judged each value", () => {
    values.scalarDatasets = [
      {
        id: "v1",
        key: "org/spine_density",
        magnitude: 1.2,
        unit: "1/µm",
        code: null,
        origin: Origin.Judged,
        createdAt: "2026-12-01T10:00:00Z",
        supersedes: { id: "v0" },
        creator: { sub: "grace" },
        createdThrough: null,
      },
    ];
    render(<AnnotationInfoSidebar annotation={annotation()} />);
    expect(screen.getByText("org/spine_density")).toBeInTheDocument();
    expect(screen.getByText("judged")).toBeInTheDocument();
    expect(screen.getByText("@lok/user:grace")).toBeInTheDocument();
    expect(screen.getByText("· revised")).toBeInTheDocument();
  });
});
