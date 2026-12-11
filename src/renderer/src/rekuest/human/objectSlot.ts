import { PortKind } from "../api/graphql";

/** Any structure: a STRUCTURE port that takes whatever the value names. */
export const OPEN_IDENTIFIER = "*";

type Port = {
  key: string;
  kind: PortKind;
  identifier?: string | null;
  children?: readonly { kind: PortKind; identifier?: string | null }[] | null;
};

const takes = (port: { kind: PortKind; identifier?: string | null }, identifier: string) =>
  port.kind === PortKind.Structure && (port.identifier === identifier || port.identifier === OPEN_IDENTIFIER);

/**
 * Where an action takes this object, and the value it gets there: the first argument of its
 * kind (or open), as the reference itself or as a one-item list. Null when it takes none.
 */
export const objectSlot = (
  args: readonly Port[],
  identifier: string,
  object: string,
): { key: string; value: unknown } | null => {
  const reference = { __identifier: identifier, object };
  for (const port of args) {
    if (takes(port, identifier)) return { key: port.key, value: reference };
    const item = port.kind === PortKind.List ? port.children?.at(0) : undefined;
    if (item && takes(item, identifier)) return { key: port.key, value: [reference] };
  }
  return null;
};
