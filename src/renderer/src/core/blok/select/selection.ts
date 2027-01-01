import * as React from "react";

/** The local a `Selectable` is bound to, as what is inside it reads and writes it. */
export type Selection = { value: unknown; setValue: (value: unknown) => void };

const isReference = (value: unknown): value is { object: unknown; __identifier: unknown } =>
  typeof value === "object" && value !== null && "object" in value && "__identifier" in value;

/** Whether two values name the same thing: references by what they refer to, scalars as written (a table's id may be a bigint, a mask's a number). */
export const sameSelection = (a: unknown, b: unknown): boolean => {
  if (a == null || b == null) return false;
  if (isReference(a) && isReference(b)) {
    return a.__identifier === b.__identifier && String(a.object) === String(b.object);
  }
  if (typeof a === "object" || typeof b === "object") return JSON.stringify(a) === JSON.stringify(b);
  return String(a) === String(b);
};

/** Set by a `Selectable parts` for the component inside it that knows its own parts. */
export const SelectablePartsContext = React.createContext<Selection | null>(null);

export const useSelectableParts = (): Selection | null => React.useContext(SelectablePartsContext);
