/** `/mikro/arraydatasets/:mask/labels/:label`: the mask's scene, zoomed in on one label. */
export const labelLink = (mask: string, label: number) =>
  `/mikro/arraydatasets/${encodeURIComponent(mask)}/labels/${label}`
