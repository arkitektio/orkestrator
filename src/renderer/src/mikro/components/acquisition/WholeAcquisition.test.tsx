// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let state: { recorded: unknown; error?: Error };

vi.mock("@/mikro/api/graphql", () => ({
  useGetArrayDatasetChannelsQuery: ({ skip }: { skip: boolean }) =>
    skip ? {} : { data: { arrayDataset: { anchors: [] } } },
}));
vi.mock("@/mikro/lib/recording/useRecording", () => ({
  useDatasetRecordingState: () => state,
  useTableRecording: vi.fn(),
}));
vi.mock("../recorded/RecordedBoxes", () => ({ RecordedBoxes: () => <p>boxes</p> }));
vi.mock("../recorded/RecordingPlan", () => ({ WholePlan: () => null }));
vi.mock("../recorded/recordedGroups", () => ({ channelNames: () => [], wholePositions: () => [] }));

import { WholeAcquisition } from "./DatasetAcquisition";

describe("WholeAcquisition", () => {
  afterEach(cleanup);

  it("is not there when nobody recorded the dataset", () => {
    state = { recorded: null };
    expect(render(<WholeAcquisition dataset={{ id: "1" }} />).container.innerHTML).toBe("");
  });

  it("says how all of it was recorded", () => {
    state = { recorded: { recording: null } };
    render(<WholeAcquisition dataset={{ id: "1" }} />);
    expect(screen.getByText("boxes")).toBeTruthy();
  });

  it("says so when the recording could not be loaded", () => {
    state = { recorded: null, error: new Error("offline") };
    render(<WholeAcquisition dataset={{ id: "1" }} />);
    expect(screen.getByText("Couldn't load how this was acquired")).toBeTruthy();
  });
});
