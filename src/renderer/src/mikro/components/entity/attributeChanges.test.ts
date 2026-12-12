import { describe, expect, it } from "vitest";
import { attributeChanges } from "./attributeChanges";

describe("attributeChanges", () => {
  it("leaves out how it was recorded and lists only what each later save changed", () => {
    const history = [
      { date: "2026-12-01", attributes: { medium: "PBS", thickness: 170 } },
      { date: "2026-12-02", attributes: { medium: "cryoprotectant", thickness: 170 } },
      { date: "2026-12-03", attributes: { medium: "cryoprotectant", thickness: 170 } },
      { date: "2026-12-04", attributes: { medium: "cryoprotectant", thickness: 170, amount: 10 } },
    ];
    expect(attributeChanges(history)).toEqual([
      { date: "2026-12-02", changed: [["medium", "cryoprotectant"]] },
      { date: "2026-12-04", changed: [["amount", 10]] },
    ]);
  });

  it("has nothing to say about a single save", () => {
    expect(attributeChanges([{ date: "2026-12-01", attributes: { a: 1 } }])).toEqual([]);
  });
});
