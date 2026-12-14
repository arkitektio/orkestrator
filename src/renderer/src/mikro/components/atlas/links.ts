/** `/mikro/entities/:id/atlas?atlas=`: an entity in its atlas (default: its species' first). */
export const entityAtlasLink = (entity: string, atlas?: string) =>
  `/mikro/entities/${encodeURIComponent(entity)}/atlas${atlas ? `?atlas=${encodeURIComponent(atlas)}` : ''}`

/** `/mikro/atlases/:id/structures/:index`: a structure is a row of its atlas's table. */
export const atlasStructureLink = (atlas: string, index: number) =>
  `/mikro/atlases/${encodeURIComponent(atlas)}/structures/${index}`
