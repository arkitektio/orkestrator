import { describe, expect, it } from "vitest";
import { AnnotationKind, KindCategory, type MarkingSamplesQuery, RuleMode } from "@/mikro/api/graphql";
import {
  annotationKindOfTool,
  markingKey,
  markingLabel,
  markingPill,
  marksDrawn,
  samplesOf,
  scopesOf,
  type MarkingTarget,
} from "./markingTarget";

type Subject = MarkingSamplesQuery["subjects"][number];
type Ref = { id: string; name: string; category: KindCategory };

const ref = ({ id, name, category }: Ref) => ({
  __typename: "Entity" as const,
  id,
  name,
  kind: {
    __typename: "EntityKind" as const,
    id: `kind-${category}`,
    label: id === "mouse" ? "Mouse" : "Slice",
    category,
    containsMode: RuleMode.Suggestion,
    contains: [],
  },
});

const subject = (depth: number, entity: Ref, wider: { sample?: Ref; subject?: Ref } = {}): Subject =>
  ({
    __typename: "Subject",
    depth,
    mention: {
      __typename: "InstanceMention",
      id: `m-${entity.id}`,
      entity: {
        ...ref(entity),
        sample: wider.sample ? ref(wider.sample) : null,
        subject: wider.subject ? ref(wider.subject) : null,
      },
    },
  }) as Subject;

const mouse = { id: "mouse", name: "Mouse 12", category: KindCategory.Specimen };
const slice = { id: "slice", name: "Slice 3", category: KindCategory.Specimen };
const other = { id: "slice-4", name: "Slice 4", category: KindCategory.Specimen };

describe("samplesOf", () => {
  it("is the most specific sample: a slice over the mouse it was cut from", () => {
    const samples = samplesOf([subject(0, slice, { subject: mouse }), subject(0, mouse)]);
    expect(samples.map((sample) => sample.id)).toEqual(["slice"]);
  });

  it("keeps only the nearest depth: what the data itself says beats its image's", () => {
    const samples = samplesOf([subject(1, other, { subject: mouse }), subject(0, slice, { subject: mouse })]);
    expect(samples.map((sample) => sample.id)).toEqual(["slice"]);
  });

  it("leaves several for the user to choose between, never guesses", () => {
    const samples = samplesOf([subject(0, slice, { subject: mouse }), subject(0, other, { subject: mouse })]);
    expect(samples.map((sample) => sample.id)).toEqual(["slice", "slice-4"]);
  });

  it("knows no sample when the data measures none", () => {
    const cell = { id: "cell", name: "Cell 1", category: KindCategory.Structure };
    expect(samplesOf([subject(0, cell)])).toEqual([]);
  });
});

describe("scopesOf", () => {
  it("offers the sample first, then the animal it is part of", () => {
    const [sample] = samplesOf([subject(0, slice, { subject: mouse })]);
    expect(scopesOf(sample).map((scope) => scope.name)).toEqual(["Slice 3", "Mouse 12"]);
  });

  it("is only the animal when it is imaged alive", () => {
    const [sample] = samplesOf([subject(0, mouse)]);
    expect(scopesOf(sample).map((scope) => scope.id)).toEqual(["mouse"]);
  });
});

describe("marking a drawn shape", () => {
  const soma: MarkingTarget = { type: "existing", entity: "n7", feature: "soma", label: "soma of Neuron 7", offeredFor: AnnotationKind.Point };

  it("marks shapes of the kind the target was picked for, and no other", () => {
    expect(marksDrawn(soma, AnnotationKind.Point)).toBe(true);
    expect(marksDrawn(soma, AnnotationKind.Polygon)).toBe(false);
  });

  it("marks any shape when picked with no tool armed", () => {
    expect(marksDrawn({ ...soma, offeredFor: null }, AnnotationKind.Polygon)).toBe(true);
  });

  it("reads the brush as the path it makes, and the pointer tools as nothing", () => {
    expect(annotationKindOfTool("BRUSH")).toBe(AnnotationKind.Path);
    expect(annotationKindOfTool("POINT")).toBe(AnnotationKind.Point);
    expect(annotationKindOfTool("SELECT")).toBeNull();
  });

  it("names the whole thing by its name", () => {
    expect(markingLabel(null, "Neuron 7")).toBe("Neuron 7");
    expect(markingLabel("soma", "a new Neuron")).toBe("soma of a new Neuron");
  });
});

describe("markingPill", () => {
  it("splits an existing target into feature | structure", () => {
    const soma: MarkingTarget = { type: "existing", entity: "7", feature: "soma", label: "soma of Neuron 7", offeredFor: null };
    expect(markingPill(soma)).toEqual({ feature: "soma", thing: "Neuron 7" });
  });

  it("calls the whole of it whole, even when its name has an \"of\"", () => {
    const whole: MarkingTarget = { type: "existing", entity: "1", feature: "general", label: "Hub of CA1", offeredFor: null };
    expect(markingPill(whole)).toEqual({ feature: "whole", thing: "Hub of CA1" });
  });

  it("names a new one by its kind", () => {
    const dot: MarkingTarget = {
      type: "new",
      kind: "k",
      kindLabel: "Luminous Dot",
      feature: "general",
      featureLabel: null,
      label: "a new Luminous Dot",
      within: "s4",
      every: false,
      offeredFor: null,
    };
    expect(markingPill(dot)).toEqual({ feature: "whole", thing: "new Luminous Dot" });
    // The same new kind in another place is another target.
    expect(markingKey(dot)).not.toBe(markingKey({ ...dot, within: "s5" }));
  });
});
