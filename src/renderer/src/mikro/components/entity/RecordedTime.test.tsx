// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const answer = vi.hoisted(() => ({ start: null as string | null, measurement: null as { start: string | null } | null }));
vi.mock("../../api/graphql", async (original) => ({
  ...(await original<typeof import("../../api/graphql")>()),
  useDatasetAcquisitionQuery: ({ skip }: { skip: boolean }) => ({
    data: skip ? undefined : { arrayDataset: { acquisitionStart: answer.start, acquisitionEnd: null } },
  }),
  useGetInstanceMentionsQuery: ({ skip }: { skip: boolean }) => ({
    data: skip ? undefined : { instanceMentions: answer.measurement ? [{ measurement: answer.measurement }] : [] },
  }),
}));

import { RecordedTime } from "./RecordedTime";

const onTaken = vi.fn();
const show = (kind: "dataset" | "table" = "dataset") => render(<RecordedTime target={{ kind, id: "1" }} taken={{}} onTaken={onTaken} />).container;

beforeEach(() => {
  onTaken.mockReset();
  answer.start = null;
  answer.measurement = null;
});
afterEach(cleanup);

it("says when the recording says the image was taken", () => {
  answer.start = "2025-12-15T12:00:00Z";
  const container = show();
  expect(container.querySelector("time")?.getAttribute("datetime")).toBe(answer.start);
  expect(container.textContent).toContain("from the recording");
  expect(screen.queryByRole("button")).toBeNull();
});

it("asks for it when the recording has no time", () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: /^Taken/ }));
  fireEvent.click(screen.getByRole("button", { name: "Now" }));
  expect(onTaken).toHaveBeenCalledWith({ start: expect.any(Date), end: undefined });
});

it("asks nothing once a measurement has the image", () => {
  answer.measurement = { start: "2025-12-15T12:00:00Z" };
  expect(show().textContent).toContain("from its measurement");
  expect(screen.queryByRole("button")).toBeNull();
});

it("says nothing of data with no recording", () => {
  expect(show("table").innerHTML).toBe("");
});
