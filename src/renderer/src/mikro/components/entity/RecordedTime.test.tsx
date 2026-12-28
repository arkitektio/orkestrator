// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const answer = vi.hoisted(() => ({ start: null as string | null, skipped: false }));
vi.mock("../../api/graphql", async (original) => ({
  ...(await original<typeof import("../../api/graphql")>()),
  useDatasetAcquisitionQuery: ({ skip }: { skip: boolean }) => {
    answer.skipped = skip;
    return { data: skip ? undefined : { arrayDataset: { acquisitionStart: answer.start, acquisitionEnd: null } } };
  },
}));

import { RecordedTime } from "./RecordedTime";

afterEach(cleanup);

it("says when the recording says the image was taken", () => {
  answer.start = "2025-12-15T12:00:00Z";
  const { container } = render(<RecordedTime target={{ kind: "dataset", id: "1" }} />);
  expect(container.querySelector("time")?.getAttribute("datetime")).toBe(answer.start);
  expect(container.textContent).toContain("from the recording");
});

it("says so when the recording has no time", () => {
  answer.start = null;
  const { container } = render(<RecordedTime target={{ kind: "dataset", id: "1" }} />);
  expect(container.textContent).toContain("doesn’t say when");
});

it("asks nothing for data with no recording", () => {
  const { container } = render(<RecordedTime target={{ kind: "table", id: "1" }} />);
  expect(answer.skipped).toBe(true);
  expect(container.innerHTML).toBe("");
});
