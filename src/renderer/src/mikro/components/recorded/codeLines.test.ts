import { describe, expect, it } from "vitest";
import type { InView } from "@/mikro/lib/recording/inView";
import { recordingAt, type RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { hold, loop, of, read, recording } from "@/mikro/lib/recording/testing";
import { CONFOCAL, DWI, MPRAGE, STED } from "./recorded.fixtures";
import { askedAt, codeText, recordingCode, viewText } from "./codeLines";

const code = (dataset: RecordedLike, view: InView = {}) =>
  recordingCode(dataset, view, askedAt(view).flatMap((position) => recordingAt(dataset, position)));
const textOf = (line: ReturnType<typeof code>[number]) => codeText([{ ...line, indent: 0 }]);
const lineOf = (lines: ReturnType<typeof code>, text: string) => {
  const found = lines.find((line) => textOf(line).includes(text));
  if (!found) throw new Error(`no line says ${text}`);
  return found;
};

describe("a recording as code", () => {
  it("is in the words of its blocks, indented by what they are in", () => {
    const text = codeText(code(CONFOCAL));
    expect(text).toContain("hold\n  Pinhole.diameter = 50 µm\n  Dish.temperature = 37 °C\ndo\n  loop z");
    expect(text).toContain("405 nm.power = 5 … 14 mW along z");
    expect(text).toContain('Emission wheel.slot = "1"');
    expect(text).toContain("read c 0 with PMT");
  });

  it("is live only where the probed pixel was recorded, with what each value was there", () => {
    const lines = code(CONFOCAL, { c: { only: [0] }, z: { only: [9] }, y: { only: [1] }, x: { only: [1] } });
    expect(lineOf(lines, "405 nm.power")).toMatchObject({ live: true, now: "14 mW" });
    expect(lineOf(lines, "561 nm.power")).toMatchObject({ live: false, now: null });
    expect(lineOf(lines, "loop z")).toMatchObject({ live: true, now: "z 9" });
    expect(lines.filter((line) => line.made).map(textOf)).toEqual([expect.stringContaining("read c 0")]);
    // Said on the line already.
    expect(lineOf(lines, "Pinhole.diameter").now).toBeNull();
  });

  it("says the range over what is on screen, in every channel that is", () => {
    const view: InView = { c: { only: [0, 1] }, z: { from: 0, to: 4 } };
    const lines = code(CONFOCAL, view);
    expect(lineOf(lines, "405 nm.power").now).toBe("5 … 9 mW");
    expect(lines.filter((line) => line.made)).toHaveLength(2);
    expect(viewText(view)).toBe("c 0, 1 · z 0 … 4");
  });

  it("tells a setting that was set again closer to the read from the one that counted", () => {
    const dataset: RecordedLike = {
      axisNames: ["t"],
      shape: [4],
      recording: recording(
        hold([of("LASER", "laser", { power: "1 milliwatt" })], {}, [
          loop(["t"], [hold([of("LASER", "laser", { power: "7 milliwatt" })], {}, [read("camera", { gives: [] })])]),
        ]),
      ),
    };
    const lines = code(dataset, { t: { only: [2] } });
    expect(lineOf(lines, "= 1 mW")).toMatchObject({ live: false, now: "set again further in" });
    expect(lineOf(lines, "= 7 mW")).toMatchObject({ live: true, now: null });
  });

  it("says what was before the read, and has the colour of a laser", () => {
    const lines = code(STED, { y: { only: [1] }, x: { only: [1] } });
    expect(lineOf(lines, "as manipulation").now).toBe("before");
    const nm = lineOf(code(CONFOCAL), "405 nm.power").tokens.find(({ kind }) => kind === "part")?.nm;
    expect(nm).toBeCloseTo(405);
  });

  it("has a line for every block of an MR sequence, each with a key of its own", () => {
    for (const dataset of [MPRAGE, DWI]) {
      const lines = code(dataset);
      const keys = lines.map(({ key }) => key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const { index } of dataset.recording!.blocks) expect(keys).toContain(String(index));
      expect(codeText(lines)).toMatch(/reconstruction[\s\S]* from \d+ k[xy]/);
    }
    expect(lineOf(code(DWI, { t: { only: [1] } }), "b value").now).toBe("1000 s/mm²");
  });
});
