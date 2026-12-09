import { describe, expect, it } from "vitest";
import { daysUntil, expiryOf, soonBefore } from "./expiryDates";

const today = new Date(2026, 11, 9);

describe("expiry", () => {
  it("counts calendar days, whatever the time of day", () => {
    expect(daysUntil("2026-12-09", new Date(2026, 11, 9, 23, 59))).toBe(0);
    expect(daysUntil("2027-01-08", today)).toBe(30);
  });

  it("says it in words, with a tone for how urgent it is", () => {
    expect(expiryOf("2026-12-06", today)).toEqual({ text: "expired 3 days ago", tone: "expired" });
    expect(expiryOf("2026-12-08", today)).toEqual({ text: "expired yesterday", tone: "expired" });
    expect(expiryOf("2026-12-09", today)).toEqual({ text: "expires today", tone: "soon" });
    expect(expiryOf("2027-01-08", today)).toEqual({ text: "expires in 30 days", tone: "soon" });
    expect(expiryOf("2027-01-09", today).tone).toBe("later");
  });

  it("asks for everything up to thirty days ahead", () => {
    expect(soonBefore(today)).toBe("2027-01-08");
  });
});
