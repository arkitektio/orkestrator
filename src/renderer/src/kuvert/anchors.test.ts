// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { markAnchors, splitText } from "./anchors";

const address = { id: "1", exact: "Hauptstr. 1,\n10115 Berlin" };

describe("anchors", () => {
  it("finds a quote in HTML whose whitespace differs, across a <br>", () => {
    document.body.innerHTML = "<p>We meet at <b>Hauptstr. 1,</b><br>10115 Berlin on Friday.</p>";
    expect(markAnchors(document.body, [address])).toEqual(["1"]);
    const marks = [...document.querySelectorAll("mark[data-kuvert-anchor='1']")].map((m) => m.textContent);
    expect(marks).toEqual(["Hauptstr. 1,", "10115 Berlin"]);
    // A second pass replaces the marks, it does not nest them.
    markAnchors(document.body, [address]);
    expect(document.querySelectorAll("mark").length).toBe(2);
    expect(document.body.textContent).toBe("We meet at Hauptstr. 1,10115 Berlin on Friday.");
  });

  it("picks the occurrence the prefix names, in plain text", () => {
    const text = "Lab: Room 4\nOffice: Room 4";
    const segments = splitText(text, [{ id: "2", exact: "Room 4", prefix: "Office: " }]);
    expect(segments).toEqual([{ text: "Lab: Room 4\nOffice: " }, { text: "Room 4", anchor: "2" }]);
  });
});
