import { describe, expect, it } from "vitest";
import { bodyOf, isBlank, mentionedIn } from "./body";

const mention = (key: string) => ({ type: "mention", key, value: key, children: [{ text: "" }] });

describe("comment bodies", () => {
  it("keeps a Plate value as it is", () => {
    const value = [{ type: "p", children: [{ text: "hi" }] }];
    expect(bodyOf(value, "ignored")).toBe(value);
  });

  it("falls back to the plain text when the JSON is no Plate value", () => {
    expect(bodyOf({ kind: "PARAGRAPH" }, "one\ntwo")).toEqual([
      { type: "p", children: [{ text: "one" }] },
      { type: "p", children: [{ text: "two" }] },
    ]);
    expect(bodyOf(null, null)).toEqual([{ type: "p", children: [{ text: "" }] }]);
  });

  it("lists who is mentioned, once each, in order", () => {
    const body = [
      { type: "p", children: [{ text: "ask " }, mention("b"), { text: " and " }, mention("a"), mention("b")] },
      { type: "blockquote", children: [mention("c")] },
    ];
    expect(mentionedIn(body)).toEqual(["b", "a", "c"]);
  });

  it("counts a mention alone as something to send", () => {
    expect(isBlank([{ type: "p", children: [{ text: "  " }] }])).toBe(true);
    expect(isBlank([{ type: "p", children: [mention("a")] }])).toBe(false);
  });
});
