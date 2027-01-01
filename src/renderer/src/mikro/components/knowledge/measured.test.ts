// @vitest-environment jsdom
import { expect, it } from "vitest";
import { kindsMeasured } from "./measured";

it("asks a window of a kind's things, and measured or not of the kind", () => {
  expect(kindsMeasured({})).toEqual({});
  expect(kindsMeasured({ measured: false })).toEqual({ measured: false });
  expect(kindsMeasured({ measured: true, measuredAfter: "a", measuredBefore: "b" })).toEqual({
    measured: true,
    having: { measuredAfter: "a", measuredBefore: "b" },
  });
});
