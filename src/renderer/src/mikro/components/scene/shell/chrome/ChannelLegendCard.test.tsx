// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChannelEvidence } from "@/mikro/api/graphql";
import { ChannelLegendCard } from "./ChannelLegendCard";
import type { Reading } from "./legendEntries";

const create = vi.hoisted(() => vi.fn());
const sample = vi.hoisted(() => ({ dyes: [] as object[] }));

vi.mock("@/mikro/api/graphql", async (original) => ({
  ...(await original<object>()),
  useKindCurvesQuery: () => ({}),
  useChannelLabellingQuery: () => ({ data: { channelLabelling: { entities: [{ id: "s" }], channels: [], dyes: sample.dyes } } }),
  useCreateClassMentionMutation: () => [create],
  useEnsureEntityKindMutation: () => [vi.fn()],
}));
vi.mock("@/mikro/components/entity/mentionTargets", () => ({ resolveSource: async () => ({ anchor: "a" }) }));
vi.mock("@/mikro/api/funcs", () => ({ useMikro: () => ({}) }));
vi.mock("@/mikro/lib/recording/useRecording", () => ({ useDatasetRecording: () => undefined }));

const kind = (label: string) => ({ id: label, key: label, label });
const entry = { key: "k", dataset: "d", channel: 1, color: "#0f0", name: null };
const reading = (more: object) =>
  ({ index: 1, name: null, shows: [], fluorophores: [], candidates: [], conflict: null, ...more }) as unknown as Reading;
const detects = (label: string) => ({ variables: { input: { verb: "DETECTS", kind: label, source: { anchor: "a" } } } });

beforeEach(() => {
  create.mockReset();
  sample.dyes = [];
});
afterEach(cleanup);

describe("ChannelLegendCard", () => {
  it("confirms a dye read off the light, with its reason said once", async () => {
    const fluorophores = [{ kind: kind("A568"), source: ChannelEvidence.Spectrum, reason: "561 nm excites it", onSample: true }];
    render(<ChannelLegendCard entry={entry} reading={reading({ fluorophores })} title="A568" />);
    expect(screen.getAllByText("561 nm excites it")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith(detects("A568")));
  });

  it("asks which one it is, and says what disagrees", async () => {
    render(
      <ChannelLegendCard entry={entry} reading={reading({ candidates: [kind("DAPI"), kind("Hoechst")], conflict: "Said to be GFP" })} title="Channel 1" />,
    );
    expect(screen.getByText("Said to be GFP")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hoechst" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith(detects("Hoechst")));
  });

  it("says how its dye came to be on the sample", () => {
    sample.dyes = [{ kind: kind("YFP"), carriedBy: [{ id: "m", name: "Mouse 7" }], events: [] }, { kind: kind("DAPI"), carriedBy: [], events: [] }];
    const fluorophores = [{ kind: kind("YFP"), source: ChannelEvidence.Asserted, reason: null, onSample: true }];
    const { container } = render(<ChannelLegendCard entry={entry} reading={reading({ fluorophores })} title="YFP" />);
    expect(screen.getByText("YFP: carried by Mouse 7")).toBeTruthy();
    expect(container.textContent).not.toContain("DAPI");
  });

  it("names the sample's dyes where none is matched to the channel, or says there is none", () => {
    sample.dyes = [{ kind: kind("DAPI"), carriedBy: [], events: [] }];
    render(<ChannelLegendCard entry={entry} reading={reading({})} title="Ch 1" />);
    expect(screen.getByText(/not matched to this channel: DAPI/)).toBeTruthy();
    cleanup();
    sample.dyes = [];
    render(<ChannelLegendCard entry={entry} reading={reading({})} title="Ch 1" />);
    expect(screen.getByText("No dye is on record for the sample.")).toBeTruthy();
  });

  it("asks nothing of a settled channel", () => {
    const fluorophores = [{ kind: kind("A568"), source: ChannelEvidence.Asserted, reason: null, onSample: true }];
    render(<ChannelLegendCard entry={entry} reading={reading({ fluorophores })} title="A568" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
