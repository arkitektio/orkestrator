import { describe, expect, it } from "vitest";
import { AnnotationKind, DescriptorOperator } from "../../api/graphql";
import { featureShapes, shapesText } from "./shapeIcons";

const requires = (operator: DescriptorOperator, value: unknown) => [{ key: "@mikro/annotation_kind", operator, value }];

describe("featureShapes", () => {
  it("reads the shapes a feature names, a mask label, and what it leaves open", () => {
    const shapes = featureShapes({
      linkables: [
        { identifier: "@mikro/annotation", requires: requires(DescriptorOperator.In, ["POINT", "POLYGON", "BOGUS"]) },
        { identifier: "@mikro/masklabel", requires: [] },
        { identifier: "@elektro/trace", requires: [] },
      ],
    });
    expect(shapes.kinds).toEqual([AnnotationKind.Point, AnnotationKind.Polygon]);
    expect(shapes.mask).toBe(true);
    expect(shapes.others).toEqual(["@elektro/trace"]);
    expect(shapesText(shapes)).toBe("Point · Polygon · Mask label · @elektro/trace");
  });

  it("says anything for no linkables and any shape for an annotation of no named kind", () => {
    expect(shapesText(featureShapes({ linkables: [] }))).toBe("Anything");
    expect(featureShapes({ linkables: [{ identifier: "@mikro/annotation", requires: [] }] }).anyShape).toBe(true);
    expect(featureShapes({ linkables: [{ identifier: "@mikro/annotation", requires: requires(DescriptorOperator.Equals, "LINE") }] }).kinds).toEqual([
      AnnotationKind.Line,
    ]);
  });
});
