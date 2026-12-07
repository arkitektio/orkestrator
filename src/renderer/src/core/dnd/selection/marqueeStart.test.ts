// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { marqueeRegionFor, scrollContainerFor } from "./marqueeStart";

let region: HTMLElement;

const html = (markup: string) => {
  region.innerHTML = markup;
};
const q = (selector: string) => region.querySelector(selector)!;

beforeEach(() => {
  document.body.innerHTML = "";
  region = document.createElement("div");
  region.dataset.enableselect = "true";
  document.body.appendChild(region);
});

describe("marqueeRegionFor", () => {
  it("starts on the region itself and on empty wrappers inside it", () => {
    html(`<div class="grid"><div class="gap"></div></div>`);
    expect(marqueeRegionFor(region)).toBe(region);
    expect(marqueeRegionFor(q(".grid"))).toBe(region);
    expect(marqueeRegionFor(q(".gap"))).toBe(region);
  });

  it("picks the nearest of nested regions", () => {
    html(`<div data-enableselect="true" class="inner"><div class="gap"></div></div>`);
    expect(marqueeRegionFor(q(".gap"))).toBe(q(".inner"));
  });

  it("refuses outside any region", () => {
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    expect(marqueeRegionFor(outside)).toBeNull();
    expect(marqueeRegionFor(null)).toBeNull();
  });

  it("refuses cards and anything inside them", () => {
    html(`<div data-selectable="true" data-object="1"><div class="inner"></div></div>`);
    expect(marqueeRegionFor(q("[data-selectable]"))).toBeNull();
    expect(marqueeRegionFor(q(".inner"))).toBeNull();
  });

  it("refuses controls", () => {
    html(`
      <button><span class="icon"></span></button>
      <a href="#"><div class="in-link"></div></a>
      <input />
      <div role="slider" class="slider"></div>
      <div contenteditable="true" class="editor"><div class="line"></div></div>
      <canvas></canvas>
    `);
    for (const sel of ["button", ".icon", ".in-link", "input", ".slider", ".line", "canvas"]) {
      expect(marqueeRegionFor(q(sel)), sel).toBeNull();
    }
  });

  it("refuses what opted out", () => {
    html(`<div data-disableselect><div class="flow"></div></div>`);
    expect(marqueeRegionFor(q(".flow"))).toBeNull();
  });

  it("refuses text, so dragging over prose still selects it", () => {
    html(`<p>Some description</p><div class="blank">   </div>`);
    expect(marqueeRegionFor(q("p"))).toBeNull();
    expect(marqueeRegionFor(q(".blank"))).toBe(region);
  });
});

describe("scrollContainerFor", () => {
  it("is the region itself when the region scrolls", () => {
    region.style.overflowY = "auto";
    expect(scrollContainerFor(region)).toBe(region);
  });

  it("is the nearest scrolling ancestor otherwise", () => {
    const scroller = document.createElement("div");
    scroller.style.overflowY = "scroll";
    document.body.appendChild(scroller);
    scroller.appendChild(region);
    expect(scrollContainerFor(region)).toBe(scroller);
  });
});
