import { formatQuantityText } from "@/core/util/units";
import { type Contrast, ContrastWeighting, Suppressed, ValueQuantity } from "@/mikro/api/graphql";
import { type Meaning, meaningText } from "../valuesText";

/** What a CT or MR image was weighted by, as a layer's anchor carries it. */
export type ContrastLike = Omit<Contrast, "__typename">;

const WEIGHTED: Record<ContrastWeighting, string> = {
  [ContrastWeighting.Attenuation]: "Attenuation",
  [ContrastWeighting.T1]: "T1-weighted",
  [ContrastWeighting.T2]: "T2-weighted",
  [ContrastWeighting.T2Star]: "T2*-weighted",
  [ContrastWeighting.ProtonDensity]: "Proton density-weighted",
  [ContrastWeighting.Diffusion]: "Diffusion-weighted",
};

const weightingText = ({ weighting, suppressed }: ContrastLike): string => {
  if (!weighting) return "Weighting unclear";
  const flair = weighting === ContrastWeighting.T2 && suppressed.includes(Suppressed.Fluid);
  const gone = suppressed.filter((one) => !(flair && one === Suppressed.Fluid)).map((one) => one.toLowerCase());
  return `${flair ? "T2-FLAIR" : WEIGHTED[weighting]}${gone.length ? `, ${gone.join(" and ")} suppressed` : ""}`;
};

/** Values that are something of their own (a phase, a speed) are called that, whatever the scan was weighted by. */
export const plainSignal = (meaning: Meaning | null) =>
  !meaning || meaning.quantity === ValueQuantity.Magnitude || meaning.quantity === ValueQuantity.Signal;

/** What the image shows: "Attenuation, HU", "T1-weighted", "Phase, rad". */
export const contrastTitle = (contrast: ContrastLike | null, meaning: Meaning | null): string | null => {
  if (contrast && plainSignal(meaning)) return weightingText(contrast);
  return meaning ? meaningText(meaning) : null;
};

const named = (name: string, value: unknown): [string, string][] =>
  value == null ? [] : [[name, formatQuantityText(value as string)]];

/** Every setting on record, by the name it goes by. */
export const contrastSettings = (contrast: ContrastLike): [string, string][] => [
  ...named("Tube voltage", contrast.tubeVoltage),
  ...named("TR", contrast.repetitionTime),
  ...named("TE", contrast.echoTime),
  ...named("TI", contrast.inversionTime),
  ...named("Flip angle", contrast.flipAngle),
  ...named("b", contrast.bValue),
];

/** The few settings a row has room for: a CT's voltage, a diffusion scan's b, else TR and TE. */
export const contrastBrief = (contrast: ContrastLike): string | null => {
  const short =
    contrast.tubeVoltage != null
      ? [formatQuantityText(contrast.tubeVoltage as string)]
      : contrastSettings(contrast)
          .filter(([name]) => (contrast.weighting === ContrastWeighting.Diffusion ? name === "b" : name === "TR" || name === "TE"))
          .map(([name, value]) => `${name} ${value}`);
  return short.join(" · ") || null;
};
