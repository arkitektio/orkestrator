import { describe, expect, it } from "vitest";
import { isSilent, needsReview } from "./updates";

const update = { asksForMore: false, scopes: [], requirements: [], settings: [], release: { settings: [] } };
const mandate = { live: true, expiresAt: null, revokedAt: null, limited: false };

describe("needsReview", () => {
  it("lets an update that asks for nothing more through", () => {
    expect(needsReview(update, mandate)).toBe(false);
  });

  it("asks when the update would drop what the user chose, or they cannot be asked about it", () => {
    expect(needsReview({ ...update, asksForMore: true }, mandate)).toBe(true);
    expect(needsReview({ ...update, release: { settings: [{}] } }, mandate)).toBe(true);
    expect(needsReview(update, { ...mandate, limited: true })).toBe(true);
    expect(needsReview(update, { ...mandate, live: false })).toBe(true);
    expect(needsReview(update, undefined)).toBe(true);
  });
});

describe("isSilent", () => {
  it("says nothing about an engine from before heartbeats", () => {
    const lastHeartbeat = "2026-01-01T00:00:00Z";
    expect(isSilent({ instanceId: "lab", lastHeartbeat })).toBe(true);
    expect(isSilent({ instanceId: null, lastHeartbeat })).toBe(false);
  });
});
