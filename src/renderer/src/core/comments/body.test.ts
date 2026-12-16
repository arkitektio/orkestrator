import { describe, expect, it } from "vitest";
import { bodyOf, isBlank, mentionNode, mentionedIn } from "./body";

const mention = (user: string) => mentionNode(user, user);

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

  it("writes a mention as kursiv reads it: the sub under `user`", () => {
    expect(mentionNode("2", "jhnnsrs")).toEqual({ type: "mention", user: "2", label: "jhnnsrs", children: [{ text: "" }] });
    // Plate's own key/value shape names nobody: the service refuses it.
    expect(mentionedIn([{ type: "p", children: [{ type: "mention", key: "2", value: "x", children: [{ text: "" }] }] }])).toEqual([]);
  });

  it("counts a mention alone as something to send", () => {
    expect(isBlank([{ type: "p", children: [{ text: "  " }] }])).toBe(true);
    expect(isBlank([{ type: "p", children: [mention("a")] }])).toBe(false);
  });
});
