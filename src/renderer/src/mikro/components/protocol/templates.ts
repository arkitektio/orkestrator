import { Blend, CircleSlash, FilePlus2, Scissors, Sparkles, Syringe } from "lucide-react";
import { KindCategory, RoleDirection } from "../../api/graphql";
import type { Glyph } from "../entity/reagentIcons";
import { BOOKING_DEFAULTS, type ProtocolValues, type RecordAfter, type RoleRow, blankRole, kindRefOf } from "./protocolForm";

/**
 * What a procedure does to things, by what goes in and what comes out. A new
 * protocol starts from one of these: it sets the participants, which can then
 * be changed like any others.
 */
export type TemplateId = "alter" | "transform" | "create" | "combine" | "end" | "blank";

type Seed = Partial<RoleRow> & { key: string };

export type ProtocolTemplate = {
  id: TemplateId;
  label: string;
  /** One line: what happens. */
  says: string;
  /** What biologists call it. */
  examples: string;
  icon: Glyph;
  /** The pictures on each side of its arrow: what goes in, what comes out. */
  goesIn: readonly (KindCategory | "nothing")[];
  comesOut: readonly (KindCategory | "same" | "nothing")[];
  roles: readonly Seed[];
};

const IN = RoleDirection.Through;
const OUT = RoleDirection.Out;
const reagent: Seed = { key: "reagent", direction: RoleDirection.In, category: KindCategory.Reagent, min: "0", max: "" };

export const PROTOCOL_TEMPLATES: readonly ProtocolTemplate[] = [
  {
    id: "alter",
    label: "Alter",
    says: "Something is treated and stays what it is.",
    examples: "An injection, a staining, a fixation, a drug application",
    icon: Syringe,
    goesIn: [KindCategory.Specimen, KindCategory.Reagent],
    comesOut: ["same"],
    roles: [{ key: "subject", direction: IN }, reagent],
  },
  {
    id: "transform",
    label: "Transform",
    says: "Something becomes something else.",
    examples: "Slicing a brain, dissociating tissue, a biopsy, a perfusion",
    icon: Scissors,
    goesIn: [KindCategory.Specimen],
    comesOut: [KindCategory.Specimen, KindCategory.Specimen],
    roles: [
      { key: "source", direction: IN },
      { key: "product", direction: OUT, category: KindCategory.Specimen, min: "1", max: "" },
    ],
  },
  {
    id: "create",
    label: "Create",
    says: "Something new appears, from nothing recorded.",
    examples: "Thawing a vial, plating cells, preparing a solution, a birth",
    icon: Sparkles,
    goesIn: ["nothing"],
    comesOut: [KindCategory.Specimen],
    roles: [{ key: "product", direction: OUT, min: "1", max: "" }],
  },
  {
    id: "combine",
    label: "Combine",
    says: "Several things go in, one comes out.",
    examples: "A crossing, a co-culture, mixing a master mix, pooling samples",
    icon: Blend,
    goesIn: [KindCategory.Specimen, KindCategory.Specimen],
    comesOut: [KindCategory.Specimen],
    roles: [
      { key: "part", direction: IN, min: "2", max: "" },
      { key: "product", direction: OUT },
    ],
  },
  {
    id: "end",
    label: "End",
    says: "Something is used up, and that is the last of it.",
    examples: "A sacrifice, discarding a culture, an empty tube",
    icon: CircleSlash,
    goesIn: [KindCategory.Specimen],
    comesOut: ["nothing"],
    roles: [{ key: "subject", direction: IN }],
  },
  {
    id: "blank",
    label: "Start blank",
    says: "None of these: say who takes part yourself.",
    examples: "",
    icon: FilePlus2,
    goesIn: [],
    comesOut: [],
    roles: [],
  },
];

/**
 * The form a template starts as. Written for an entity (`recordFor`), the
 * first thing that goes in admits that entity's kind; a template nothing goes
 * into gets it as a participant all the same, so the event can be recorded.
 */
export const templateValues = (template: ProtocolTemplate, recordFor?: RecordAfter): ProtocolValues => {
  const roles = template.roles.map((seed) => blankRole(seed));
  if (recordFor) {
    const first = roles.find((role) => role.direction === IN && role.category === "ANY");
    if (first) first.kinds = [kindRefOf(recordFor.kind)];
    else roles.unshift(blankRole({ key: "subject", kinds: [kindRefOf(recordFor.kind)] }));
  }
  return { name: "", change: "", roles, parameters: [], ...BOOKING_DEFAULTS };
};
