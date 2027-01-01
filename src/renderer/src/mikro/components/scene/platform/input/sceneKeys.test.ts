// @vitest-environment jsdom
import { expect, it, vi } from "vitest";

import { noteViewportPress, viewportHasKeys } from "./sceneKeys";

it("gives the keys to one scene on screen, the quad's panels answering as one", () => {
  document.body.innerHTML = `
    <div id="hidden" data-scene-viewport><i></i></div>
    <div id="a" data-scene-viewport><i></i></div>
    <div id="quad" data-scene-viewport><b data-scene-viewport><i></i></b><u data-scene-viewport><i></i></u></div>`;
  const hidden = new Set(["hidden"]);
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return (hidden.has(this.id) ? [] : [{}]) as unknown as DOMRectList;
  });
  const inside = (selector: string) => document.querySelector(`${selector} i`);
  const holders = () => ["#hidden", "#a", "#quad b", "#quad u"].filter((selector) => viewportHasKeys(inside(selector)));

  expect(holders()).toEqual(["#a"]);
  noteViewportPress(inside("#quad u"));
  expect(holders()).toEqual(["#quad b", "#quad u"]);
  // Its tab goes to the back: the keys go to what is on screen.
  hidden.add("quad");
  expect(holders()).toEqual(["#a"]);
});
