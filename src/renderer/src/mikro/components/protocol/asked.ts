import { mentionedParameterKeys } from "./parameterMentions";
import { mentionedKeys } from "./roleMentions";

type Keyed = { key: string };

/**
 * What recording an event of a protocol version asks for: only the
 * participants its steps name with @ and the values they name with #. What is
 * declared but never named in the steps is not asked. `keep` is a role asked
 * for anyway: the one an entity the form was opened from takes part in.
 *
 * Steps that name nothing at all (written before naming, or never written)
 * cannot say what to ask, so everything declared is asked, as before.
 */
export const askedOf = <R extends Keyed, P extends Keyed>(
  version: { document?: unknown; roles: readonly R[]; parameters: readonly P[] },
  keep?: string,
): { roles: R[]; parameters: P[]; named: boolean } => {
  const steps = Array.isArray(version.document) ? (version.document as readonly unknown[]) : [];
  const roles = mentionedKeys(steps);
  const values = mentionedParameterKeys(steps);
  if (roles.size === 0 && values.size === 0) return { roles: [...version.roles], parameters: [...version.parameters], named: false };
  return {
    roles: version.roles.filter((role) => roles.has(role.key) || role.key === keep),
    parameters: version.parameters.filter((parameter) => values.has(parameter.key)),
    named: true,
  };
};
