/** `/mikro/entities/:id/atlas?atlas=`: an entity in its atlas (default: its species' first). */
export const entityAtlasLink = (entity: string, atlas?: string) =>
  `/mikro/entities/${encodeURIComponent(entity)}/atlas${atlas ? `?atlas=${encodeURIComponent(atlas)}` : ''}`
