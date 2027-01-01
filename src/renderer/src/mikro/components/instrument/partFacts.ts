import { formatDisplay } from "@/core/util/quantities";
import { PartScope, type PartNominalFragment, type PartRefFragment } from "@/mikro/api/graphql";
import type { ElementDetail } from "../lightpath/lightPathModel";
import { nominalDetails } from "../recorded/recordedPath";
import { kindLabel, partMake } from "./instrumentFacts";

/** What can be said of a part: one physical piece, a product, or a design. */

/** What a part is called: the label it was first seen with, else its make, else its kind. */
export const partTitle = (part: Pick<PartRefFragment, "label" | "manufacturer" | "model" | "kind">): string =>
  part.label.trim() || partMake(part) || kindLabel(part.kind);

/** How much its key names. A product may be on several machines at once; one piece can not. */
export const SCOPE: Record<PartScope, { label: string; hint: string }> = {
  [PartScope.Unit]: { label: "One piece", hint: "One physical piece, known by its serial number or device id" },
  [PartScope.Product]: { label: "Product", hint: "A model anyone can buy: every piece of it is this part" },
  [PartScope.Schematic]: { label: "Design", hint: "A design, with its version: everything built from it is this part" },
};

const words = (value: string | null | undefined) => value?.toLowerCase().replaceAll("_", " ");
const quantity = (value: string | null | undefined) => (value == null ? null : formatDisplay(value));
const yes = (value: boolean | null | undefined, said: string) => (value ? said : null);

/** What it is sold as, whatever sort of part it is. */
export const nominalFacts = (nominal: PartNominalFragment | null | undefined): ElementDetail[] => {
  if (!nominal) return [];
  const others: [string, string | number | null | undefined][] = [
    ["detector", words(nominal.detectorType)],
    ["rows", nominal.rows],
    ["made of", nominal.material],
    ["thickness", quantity(nominal.thickness)],
    ["diameter", quantity(nominal.diameter)],
    ["sits at", words(nominal.column)],
    ["emitter", words(nominal.emitter)],
    ["energy spread", quantity(nominal.energySpread)],
    ["Cs", quantity(nominal.sphericalAberration)],
    ["Cc", quantity(nominal.chromaticAberration)],
    ["corrects", nominal.corrects?.map(words).join(", ")],
    ["in the column", yes(nominal.inColumn, "yes")],
    ["ions", nominal.species],
    ["field strength", quantity(nominal.fieldStrength)],
    ["bore", quantity(nominal.bore)],
    ["strongest gradient", quantity(nominal.maxAmplitude)],
    ["slew rate", quantity(nominal.maxSlewRate)],
    ["coil", words(nominal.coilType)],
    ["does", [yes(nominal.transmits, "transmits"), yes(nominal.receives, "receives")].filter(Boolean).join(", ")],
    ["channels", nominal.channels],
    ["nuclei", nominal.nuclei?.join(", ")],
    ["electrode", words(nominal.electrodeType)],
    ["resistance", quantity(nominal.resistance)],
    ["contacts", nominal.contacts],
    ["filled with", nominal.filling],
    ["bits", nominal.bits],
    ["tilts up to", quantity(nominal.maxTilt)],
    ["cooled", yes(nominal.cryo, "for frozen specimens")],
    ...(nominal.specs ?? []).map(({ name, quantity: amount, number, text, flag }): [string, string | number | null | undefined] => [
      name,
      amount != null ? formatDisplay(amount) : (number ?? text ?? (flag == null ? null : flag ? "yes" : "no")),
    ]),
  ];
  return [
    ...nominalDetails({ nominal }),
    ...others.flatMap(([label, value]) => (value == null || value === "" ? [] : [{ label, value: String(value) }])),
  ];
};

/** The same in one line, for a row: "60× · NA 1.4 · oil". */
export const nominalLine = (nominal: PartNominalFragment | null | undefined): string =>
  nominalFacts(nominal)
    .slice(0, 4)
    .map(({ label, value }) => (BARE.has(label) ? value : `${label} ${value}`))
    .join(" · ");
/** Said well enough by the value alone. */
const BARE: ReadonlySet<string> = new Set(["sold as", "magnification", "immersion", "type", "detector", "emitter", "coil", "electrode"]);

export type Identified = {
  identifiers?: readonly { app?: string; scope?: `${PartScope}`; value: string }[] | null;
  partKey?: string | null;
};

/** Which part an element is. The same app, scope and key is the same part: nothing here is guessed. */
export const partOf = <P extends { app: string; scope?: `${PartScope}` | null; key: string }>(element: Identified, parts: readonly P[]): P | undefined =>
  parts.find((part) =>
    element.partKey != null
      ? part.key === element.partKey
      : element.identifiers?.some(({ app, scope, value }) => part.app === app && part.scope === scope && part.key === value),
  );
