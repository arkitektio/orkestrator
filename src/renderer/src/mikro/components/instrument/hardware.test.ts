import { describe, expect, it } from "vitest";
import { CurveKind, PartScope } from "@/mikro/api/graphql";
import { recordingAt } from "@/mikro/lib/recording/recordingAt";
import { drawingsAt, hardwareDrawings, type Drawing } from "../recorded/drawingAt";
import { CONFOCAL, MPRAGE, PATCHED, STEM } from "../recorded/recorded.fixtures";
import { buildLightPath } from "../lightpath/lightPathModel";
import { hardwareLines, oneAtATime } from "./hardware";
import { curveSpan, drawnCurves } from "./opticalCurves";
import { partOf } from "./partFacts";

type Hardware = Parameters<typeof hardwareLines>[0];
const EMPTY = { groups: [], elements: [], edges: [] };
const part = (id: string, key: string, over: object = {}) => ({ id, key, app: "zen", scope: PartScope.Product, kind: "OBJECTIVE", label: "Plan Apo", ...over });

describe("an instrument by itself", () => {
  it("draws every way light can go, with all lasers and all detectors", () => {
    const [drawing, ...others] = hardwareDrawings(CONFOCAL.recordedWith!);
    expect(others).toEqual([]);
    if (drawing?.kind !== "light") throw new Error("expected a light path");
    const { elements, beams, epi } = buildLightPath(drawing.path);
    expect(elements.map(({ id }) => id)).toEqual(["l405", "l561", "dichroic", "scan", "obj", "stage", "pinhole", "wheel", "pmt", "hyd"]);
    expect(beams).toHaveLength(12);
    expect(epi).toBe(true);
    const wheel = drawing.path.elements.find(({ id }) => id === "wheel")!;
    expect(wheel.details).toContainEqual({ label: "one of", value: "450/50, 600/50" });
    // How long it recorded is of a recording, and there is none.
    expect(drawing.path.elements.flatMap(({ details }) => details.map(({ label }) => label))).not.toContain("recorded for");
  });

  it("draws other machines too", () => {
    const kinds = [MPRAGE, STEM, PATCHED].map((one) => hardwareDrawings(one.recordedWith!).map(({ kind }) => kind));
    expect(kinds).toEqual([["mr"], ["em"], ["rig"]]);
  });

  it("lists its parts with where they are, and links one only when app, scope and key agree", () => {
    const elements = CONFOCAL.recordedWith!.elements.map((one) =>
      one.id === "obj" ? { ...one, identifiers: [{ app: "zen", scope: PartScope.Product, value: "421462" }] } : one,
    );
    const instrument = {
      elements,
      graph: EMPTY,
      parts: [part("1", "421462"), part("2", "stand", { kind: "BODY", label: "LSM 980" })],
    } as unknown as Hardware;
    const lines = hardwareLines(instrument);
    expect(lines.map(({ name }) => name)).not.toContain("Dish");
    expect(lines.find(({ key }) => key === "obj")!.part?.id).toBe("1");
    expect(lines.find(({ key }) => key === "f600")).toMatchObject({ where: "slot 2 of Emission wheel" });
    // The microscope itself is no element of it, and still a part.
    expect(lines[lines.length - 1]).toMatchObject({ name: "LSM 980", kind: "BODY" });
    expect(oneAtATime(instrument)).toEqual([{ name: "Emission wheel", choices: ["1: 450/50", "2: 600/50"] }]);
    const other = { identifiers: [{ app: "zen", scope: PartScope.Unit, value: "421462" }] };
    expect(partOf(other, instrument.parts)).toBeUndefined();
  });

  it("draws each element as the part it is: in a changer, what was in the beam", () => {
    const keys: Record<string, string> = { obj: "421462", f450: "450", f600: "600" };
    const recordedWith = {
      ...CONFOCAL.recordedWith!,
      elements: CONFOCAL.recordedWith!.elements.map((one) =>
        keys[one.id] ? { ...one, identifiers: [{ app: "zen", scope: PartScope.Product, value: keys[one.id] }] } : one,
      ),
      parts: Object.entries(keys).map(([id, key]) => part(`part-${id}`, key)),
    };
    const partsOf = ([drawing]: Drawing[]) => {
      if (drawing?.kind !== "light") throw new Error("expected a light path");
      return Object.fromEntries(drawing.path.elements.flatMap(({ id, part }) => (part ? [[id, part]] : [])));
    };
    expect(partsOf(hardwareDrawings(recordedWith))).toEqual({ obj: "part-obj" });
    const dataset = { ...CONFOCAL, recordedWith };
    const recorded = partsOf(drawingsAt(dataset, recordingAt(dataset, { c: 0 })[0], { c: 0 }));
    expect(recorded.obj).toBe("part-obj");
    expect(recorded.wheel).toMatch(/^part-f(450|600)$/);
  });

  it("falls back to the graph of one that states name", () => {
    const instrument = {
      elements: [],
      parts: [part("9", "zen:lamp", { kind: "LAMP" })],
      graph: {
        ...EMPTY,
        elements: [{ __typename: "LampElement", id: "lamp", kind: "LAMP", label: "HXP", ports: [], partKey: "zen:lamp", lampType: "halide" }],
        groups: [{ name: "Turret", elements: ["lamp"] }],
      },
    } as unknown as Hardware;
    expect(hardwareLines(instrument)).toHaveLength(1);
    expect(hardwareLines(instrument)[0]).toMatchObject({ name: "HXP", part: { id: "9" }, facts: [{ label: "Type", value: "halide" }] });
    expect(oneAtATime(instrument)).toEqual([{ name: "Turret", choices: ["HXP"] }]);
  });
});

describe("a part's spectrum", () => {
  it("reads bands, edges and tables, whatever unit they are in", () => {
    const curves = drawnCurves({
      surfaces: [],
      transmission: { kind: CurveKind.LongPass, edge: "0.5 µm" },
      reflection: { kind: CurveKind.Bands, bands: [{ min: "350 nm", max: "495 nm" }] },
      emission: { kind: CurveKind.Table, points: [{ wavelength: "820 nm", value: 0.2 }, { wavelength: "600 nm", value: 1 }] },
    } as Parameters<typeof drawnCurves>[0]);
    expect(curves[0]!.windows[0]!.min).toBeCloseTo(500);
    expect(curves[0]!.windows[0]!.max).toBeNull();
    expect(curves[2]!.points.map(([nm]) => Math.round(nm))).toEqual([600, 820]);
    const span = curveSpan(curves);
    expect([Math.round(span.from), Math.round(span.to)]).toEqual([330, 840]);
    expect(drawnCurves(null)).toEqual([]);
  });
});
