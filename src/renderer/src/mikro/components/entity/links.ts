/** `/mikro/reagents`: every reagent. */
export const REAGENTS_LINK = "/mikro/reagents";

/** `/mikro/reagents/:id`: one reagent (a kind of the reagent category), on its own page. */
export const reagentLink = (kind: string) => `${REAGENTS_LINK}/${encodeURIComponent(kind)}`;

/** `/mikro/entitykinds/:id/schema`: what a kind's entities record and what it does, edited on a page of its own (a reagent's too). */
export const kindSchemaLink = (kind: string) => `/mikro/entitykinds/${encodeURIComponent(kind)}/schema`;

/** `/mikro/entitykinds/:id/features/:feature`: one feature of a kind (it has no id of its own), with what marks and measures it. */
export const kindFeatureLink = (kind: string, feature: string) =>
  `/mikro/entitykinds/${encodeURIComponent(kind)}/features/${encodeURIComponent(feature)}`;

/** `/mikro/entitykinds/:id/data`: the data measuring something of a kind, newest first, parentless only. */
export const kindDataLink = (kind: string) => `/mikro/entitykinds/${encodeURIComponent(kind)}/data`;
