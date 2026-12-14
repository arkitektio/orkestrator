// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { type HistoryEntryFragment, RoleDirection } from "../../api/graphql";
import { bornAt, type Entry, foldQuietRuns } from "./EntityTimeline";

const quiet = (key: string): Entry => ({ kind: "change", start: "2026-12-12", key, changed: [] });
const event = (key: string): Entry => ({ kind: "event", start: "2026-05-01", key, entries: [] });
const keys = (rows: ReturnType<typeof foldQuietRuns>) => rows.map((row) => row.entry.key);

describe("foldQuietRuns", () => {
  it("keeps short runs of bookkeeping rows as they are", () => {
    const rows = foldQuietRuns([quiet("a"), quiet("b"), event("e"), quiet("c")], new Set());
    expect(keys(rows)).toEqual(["a", "b", "e", "c"]);
    expect(rows.every((row) => !row.run)).toBe(true);
  });

  it("folds a run of three or more into its first row", () => {
    const rows = foldQuietRuns([event("e1"), quiet("a"), quiet("b"), quiet("c"), event("e2")], new Set());
    expect(keys(rows)).toEqual(["e1", "a", "e2"]);
    expect(rows[1]!.run).toEqual({ key: "a", size: 3, folded: true });
  });

  it("shows the whole run once opened", () => {
    const rows = foldQuietRuns([quiet("a"), quiet("b"), quiet("c"), event("e")], new Set(["a"]));
    expect(keys(rows)).toEqual(["a", "b", "c", "e"]);
    expect(rows[0]!.run).toEqual({ key: "a", size: 3, folded: false });
  });
});

const took = (id: string, entity: string, start: string, direction: RoleDirection) =>
  ({
    id,
    role: "r",
    parameters: {},
    entity: { id: entity, name: entity },
    event: { start, participants: [{ id, role: "r", direction, entity: { id: entity, name: entity } }] },
  }) as unknown as HistoryEntryFragment;

describe("bornAt", () => {
  it("is the start of the event it came out of", () => {
    const history = [
      took("p1", "brain", "2026-05-15", RoleDirection.Out),
      took("p2", "slice", "2026-05-16", RoleDirection.Out),
      took("p3", "slice", "2026-05-18", RoleDirection.Through),
    ];
    expect(bornAt(history, "slice")).toBe("2026-05-16");
  });

  it("is null when nothing it came out of is recorded", () => {
    expect(bornAt([took("p1", "slice", "2026-05-18", RoleDirection.Through)], "slice")).toBeNull();
  });
});
