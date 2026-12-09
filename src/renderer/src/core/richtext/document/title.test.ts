import { describe, expect, it } from "vitest";
import { hasTitle, markTitle, titleNode, titleOf, withTitle } from "./title";

const chip = (role: string) => ({ type: "role", role, children: [{ text: "" }] });
const asKey = (node: { type?: string }) => (node.type === "role" ? (node as { role: string }).role : undefined);

describe("a document whose first block is its title", () => {
  it("puts the name in front of one without, and a line to write in under it", () => {
    expect(withTitle(undefined, "AAV injection")).toEqual([titleNode("AAV injection"), { type: "p", children: [{ text: "" }] }]);
  });

  it("does not take a heading it opens with for its title unless marked so", () => {
    const steps = [{ type: "h1", children: [{ text: "Preparation" }] }];
    expect(hasTitle(steps)).toBe(false);
    expect(withTitle(steps, "AAV injection")).toEqual([titleNode("AAV injection"), ...steps]);
  });

  it("reads its title with chips as their keys, and keeps one that still reads as the name", () => {
    const doc = [titleNode("", [{ text: "Inject the " }, chip("mouse")]), { type: "p", children: [{ text: "Then wait." }] }];
    expect(titleOf(doc, asKey)).toBe("Inject the mouse");
    expect(withTitle(doc, "Inject the mouse", { authoritative: true, inline: asKey })[0]).toEqual(doc[0]);
  });

  it("takes the name again when renamed elsewhere, but not for a version, which keeps what it was called", () => {
    const doc = [titleNode("Old name"), { type: "p", children: [{ text: "Steps" }] }];
    expect(withTitle(doc, "New name", { authoritative: true })[0]).toEqual(titleNode("New name"));
    expect(withTitle(doc, "New name")[0]).toEqual(titleNode("Old name"));
  });

  it("marks the first block as the title when sent, whatever was done to it", () => {
    expect(markTitle([{ type: "p", children: [{ text: "Fix" }] }])[0]).toEqual({ type: "h1", title: true, children: [{ text: "Fix" }] });
    expect(markTitle([])).toEqual([titleNode("")]);
  });
});
