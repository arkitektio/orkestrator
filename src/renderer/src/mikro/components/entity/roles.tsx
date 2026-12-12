import { FlaskConical, PackagePlus, Users } from "lucide-react";
import { KindCategory, type ProtocolRoleFragment, RoleDirection } from "../../api/graphql";
import { CATEGORY_ICON } from "../knowledge/icons";
import type { Glyph } from "./reagentIcons";

/** A protocol's roles as a person meets them: who can fill one, how many it wants, and the picture it goes by. */

/**
 * Whether an entity of this kind can fill the role. What the event makes is no
 * one's to fill; the implicit "reagent used" only a reagent's; a role naming
 * kinds, categories or tags takes those, and one naming none takes anything.
 */
export const canPlay = (
  role: Pick<ProtocolRoleFragment, "direction" | "kinds" | "categories"> & { tags?: readonly string[]; implicit?: boolean },
  kind: { id: string; category: KindCategory; tags?: readonly string[] },
) => {
  if (role.direction === RoleDirection.Out) return false;
  if (role.implicit) return kind.category === KindCategory.Reagent;
  const tags = role.tags ?? [];
  if (!role.kinds.length && !role.categories.length && !tags.length) return true;
  return (
    role.kinds.some((admitted) => admitted.id === kind.id) ||
    role.categories.includes(kind.category) ||
    tags.some((tag) => kind.tags?.includes(tag))
  );
};

/** "reagent used", or the role's own word. */
export const roleName = (role: Pick<ProtocolRoleFragment, "key" | "implicit">) => (role.implicit ? "reagent used" : role.key);

/**
 * A role's picture: the flask for reagents, a new package for what the event
 * makes, the category's own icon when it admits one category, else the flask
 * for what is put in and people for what it is done to.
 */
export const roleIcon = (role: Pick<ProtocolRoleFragment, "direction" | "categories" | "implicit">): Glyph => {
  if (role.implicit) return FlaskConical;
  if (role.direction === RoleDirection.Out) return PackagePlus;
  if (role.categories.length === 1) return CATEGORY_ICON[role.categories[0]!];
  return role.direction === RoleDirection.In ? FlaskConical : Users;
};

/** How a role takes part, in a word or two. */
export const DIRECTION_WORD: Record<RoleDirection, string> = {
  [RoleDirection.Through]: "done to",
  [RoleDirection.In]: "put in",
  [RoleDirection.Out]: "made",
};

/** How many a role wants, in words: "one", "at least 2", "up to 3", "2 to 4", "any number". */
export const roleCount = (role: Pick<ProtocolRoleFragment, "min" | "max">): string => {
  const { min, max } = role;
  if (max != null && min === max) return min === 1 ? "one" : `${min}`;
  if (max == null) return min > 0 ? `at least ${min}` : "any number";
  return min > 0 ? `${min} to ${max}` : `up to ${max}`;
};
