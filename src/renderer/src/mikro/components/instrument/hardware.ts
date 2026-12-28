import type { DetailInstrumentFragment, ListPartFragment } from "@/mikro/api/graphql";
import { elementDetails, type ElementDetail } from "../lightpath/lightPathModel";
import { isPart, kindLabel, partMake, partName } from "./instrumentFacts";
import { nominalFacts, partOf, partTitle } from "./partFacts";

/** One line of what an instrument has. */
export type HardwareLine = {
  key: string;
  name: string;
  kind: string;
  make: string | null;
  serialNumber: string | null;
  facts: ElementDetail[];
  /** The part it is, when it was keyed as one: the same one in any instrument. */
  part?: ListPartFragment;
  /** Where in the instrument: "slot 2 of Emission wheel". */
  where: string | null;
};

/** Of parts that share one place, which is what: only one is used at a time. */
export type OneAtATime = { name: string; choices: string[] };

type Hardware = Pick<DetailInstrumentFragment, "elements" | "parts" | "graph">;

const fromPart = (part: ListPartFragment): HardwareLine => ({
  key: `part:${part.id}`,
  name: partTitle(part),
  kind: part.kind,
  make: partMake(part),
  serialNumber: part.serialNumber ?? null,
  facts: nominalFacts(part.nominal),
  part,
  where: null,
});

/**
 * All an instrument has, the sample aside. One that states name has its parts in
 * its graph. A part no element is (the microscope's own body) comes last.
 */
export const hardwareLines = ({ elements, parts, graph }: Hardware): HardwareLine[] => {
  const byId = new Map(elements.map((one) => [one.id, one]));
  const places = new Map<string, string>();
  for (const one of elements) {
    for (const { name, holds } of one.slots ?? []) if (holds) places.set(holds, `slot ${name} of ${partName(one)}`);
    for (const held of one.holds ?? []) if (!places.has(held) && byId.has(held)) places.set(held, `on ${partName(one)}`);
  }
  const lines: HardwareLine[] =
    elements.length > 0
      ? elements.filter(isPart).map((one) => ({
          key: one.id,
          name: partName(one),
          kind: one.kind,
          make: partMake(one),
          serialNumber: one.serialNumber ?? null,
          facts: nominalFacts(one.nominal),
          part: partOf(one, parts),
          where: places.get(one.id) ?? null,
        }))
      : graph.elements.filter(isPart).map((one) => ({
          key: one.id,
          name: partName(one),
          kind: one.kind,
          make: partMake(one),
          serialNumber: null,
          // Maker and model have a column of their own.
          facts: elementDetails(one).filter(({ label }) => label !== "Manufacturer" && label !== "Model"),
          part: partOf(one, parts),
          where: null,
        }));
  const listed = new Set(lines.map(({ part }) => part?.id));
  return [...lines, ...parts.filter(({ id }) => !listed.has(id)).map(fromPart)];
};

export const oneAtATime = ({ elements, graph }: Hardware): OneAtATime[] => {
  if (elements.length > 0) {
    const names = new Map(elements.map((one) => [one.id, partName(one)]));
    return elements.flatMap((one) =>
      one.slots?.length
        ? [{ name: partName(one), choices: one.slots.map(({ name, holds }) => (holds ? `${name}: ${names.get(holds) ?? holds}` : `${name}: empty`)) }]
        : [],
    );
  }
  const names = new Map(graph.elements.map((one) => [one.id, one.label || kindLabel(one.kind)]));
  return graph.groups
    .filter((group) => group.elements.length > 0)
    .map((group) => ({ name: group.name, choices: group.elements.map((id) => names.get(id) ?? id) }));
};
