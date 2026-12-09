/** One save of an entity: every attribute as it left them. */
export type AttributeSave = { date: string; attributes: unknown; user?: { sub: string } | null };

/** A value one attribute held, from the save that set it until the next change. */
export type CellVersion = { value: unknown; since: string; by: string | null };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * The values one attribute has held, newest first: a save that left it as it
 * was is not a version of it. A cleared value is a version too (`null`).
 */
export const cellVersions = (saves: readonly AttributeSave[], key: string): CellVersion[] => {
  const versions: CellVersion[] = [];
  const ordered = [...saves].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const save of ordered) {
    const value = ((save.attributes ?? {}) as Record<string, unknown>)[key] ?? null;
    const last = versions[versions.length - 1];
    // Before it was first set it was nothing, which is no version.
    if (last ? same(last.value, value) : value === null) continue;
    versions.push({ value, since: save.date, by: save.user?.sub ?? null });
  }
  return versions.reverse();
};
