/** What an Antibody Registry entry's name says: its host, and for a secondary the species it is against.
 *  The registry's own target for a secondary is unreliable ("IgG(H+L)", "IgG", "Guinea Pig IgG (H+L)"). */

const SPECIES = [
  'guinea pig',
  'mouse',
  'rat',
  'rabbit',
  'goat',
  'donkey',
  'chicken',
  'sheep',
  'horse',
  'human',
  'hamster',
  'llama',
  'alpaca',
  'camel',
  'bovine',
  'cow',
  'pig',
  'cat',
  'dog',
  'monkey'
]
const SPECIES_RE = SPECIES.map((s) => s.replace(' ', '[\\s-]+')).join('|')
const AGAINST = new RegExp(`anti[\\s-]*(${SPECIES_RE})\\b`, 'i')
const RAISED = new RegExp(`\\b(${SPECIES_RE})[\\s-]+anti\\b`, 'i')
const IMMUNOGLOBULIN = /\bIg[GMYAE]\d?\b|IgG/

const tidy = (species: string) => {
  const s = species.toLowerCase().replace(/[\s-]+/g, ' ')
  return s[0]!.toUpperCase() + s.slice(1)
}

export type AntibodyReading = {
  host?: string
  /** A secondary: against another species' immunoglobulin. */
  secondary: boolean
  /** The species for a secondary, the target for a primary. */
  against?: string
}

export const readAntibody = (entry: {
  label: string
  host?: string | null
  target?: string | null
}): AntibodyReading => {
  const said = `${entry.label} ${entry.target ?? ''}`
  const against = said.match(AGAINST)?.[1]
  const secondary = !!against && IMMUNOGLOBULIN.test(said)
  const raised = entry.host?.trim() || said.match(RAISED)?.[1]
  return {
    host: raised ? tidy(raised) : undefined,
    secondary,
    against: secondary ? tidy(against!) : entry.target?.trim() || undefined
  }
}
