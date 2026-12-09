/** `/mikro/reagents`: every reagent. */
export const REAGENTS_LINK = "/mikro/reagents";

/** `/mikro/reagents/:id`: one reagent (a kind of the reagent category), on its own page. */
export const reagentLink = (kind: string) => `${REAGENTS_LINK}/${encodeURIComponent(kind)}`;
