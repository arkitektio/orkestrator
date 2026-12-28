// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChannelEvidence } from "@/mikro/api/graphql";
import { ChannelLegendCard } from "./ChannelLegendCard";
import type { Reading } from "./legendEntries";

const create = vi.hoisted(() => vi.fn());

vi.mock("@/mikro/api/graphql", async (original) => ({
  ...(await original<object>()),
  useKindCurvesQuery: () => ({}),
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

beforeEach(() => create.mockReset());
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

  it("asks nothing of a settled channel", () => {
    const fluorophores = [{ kind: kind("A568"), source: ChannelEvidence.Asserted, reason: null, onSample: true }];
    render(<ChannelLegendCard entry={entry} reading={reading({ fluorophores })} title="A568" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
