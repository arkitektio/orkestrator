/**
 * The mask designer's draw order in the flat view: the draft over the image
 * and the label layers (it is what is being edited), a tool's preview over
 * the draft, the brush ring and the lasso's outline over everything.
 */
export const DRAFT_RENDER_ORDER = 1000;
export const PREVIEW_RENDER_ORDER = 1001;
export const OUTLINE_RENDER_ORDER = 1002;
