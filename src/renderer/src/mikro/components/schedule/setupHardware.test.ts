import { describe, expect, it } from "vitest";
import type { PartRefFragment } from "@/mikro/api/graphql";
import { isBackwards, type PartStay, setupPartsInput, stayText, thereFirst, withParts } from "./setupHardware";

const part = (id: string) => ({ id, key: id, app: "zen", kind: "LASER", label: id }) as PartRefFragment;
const stay = (id: string, since: string | null = null, until: string | null = null): PartStay => ({ part: part(id), since, until });

describe("the parts of a setup", () => {
  it("adds onto the list, keeping every other part and its exact times", () => {
    const before = [stay("a", "2026-01-02T03:04:05.123456+00:00"), stay("b", null, "2026-02-01T00:00:00+00:00")];
    const after = withParts(before, [part("a"), part("b"), part("c")], { since: "2026-12-01T09:00:00Z", until: null });
    // `a` is there already; `b` had left, and comes back.
    expect(setupPartsInput("7", after)).toEqual({
      setup: "7",
      parts: [
        { part: "a", since: "2026-01-02T03:04:05.123456+00:00", until: null },
        { part: "b", since: null, until: "2026-02-01T00:00:00+00:00" },
        { part: "b", since: "2026-12-01T09:00:00Z", until: null },
        { part: "c", since: "2026-12-01T09:00:00Z", until: null },
      ],
    });
  });

  it("lists what is still there first, and says when each was", () => {
    const gone = stay("old", "2025-03-03T12:00:00Z", "2026-05-04T12:00:00Z");
    expect(thereFirst([gone, stay("new")]).map((one) => one.part.id)).toEqual(["new", "old"]);
    expect(stayText(gone)).toBe("3 Mar 2025 – 4 May 2026");
    expect(stayText(stay("x"))).toBe("always");
    expect(isBackwards({ since: gone.until, until: gone.since })).toBe(true);
  });
});
