import { Badge } from '@/core/ui/badge'
import { openInBrowser } from '@/core/util/openInBrowser'
import { ExternalLink, X } from 'lucide-react'
import type { KindSource } from '../../api/graphql'
import { useMolecule } from './chemistry'
import { SOURCE_LABELS } from './KindLookup'

/** A SMILES drawn, with the formula and weight RDKit reads from it. */
export const StructureView = ({
  smiles,
  width = 260,
  height = 180
}: {
  smiles: string
  width?: number
  height?: number
}) => {
  const { molecule, error } = useMolecule(smiles, width, height)
  if (error) return <p className="text-xs text-destructive">{error}</p>
  if (!molecule)
    return <div className="animate-pulse rounded bg-muted/40" style={{ width, height }} />
  return (
    <figure className="grid justify-items-start gap-1">
      {/* RDKit's own SVG for a structure it parsed; not user markup. */}
      <div
        className="rounded bg-white [&_svg]:block"
        dangerouslySetInnerHTML={{ __html: molecule.svg }}
      />
      <figcaption className="text-xs text-muted-foreground">
        <span className="font-mono">{molecule.formula}</span> · {molecule.weight.toFixed(2)} g/mol
      </figcaption>
    </figure>
  )
}

type Identifier = { source: KindSource; accession: string; url?: string }

/** A kind's database entries as links; with `onRemove`, removable. */
export const IdentifierBadges = ({
  identifiers,
  onRemove
}: {
  identifiers: readonly Identifier[]
  onRemove?: (identifier: Identifier) => void
}) => (
  <span className="flex flex-wrap gap-1">
    {identifiers.map((i) => (
      <Badge key={`${i.source}:${i.accession}`} variant="outline" className="gap-1 font-normal">
        <span className="text-muted-foreground">{SOURCE_LABELS[i.source].label}</span>
        {i.url ? (
          <button
            type="button"
            className="inline-flex items-center gap-0.5 hover:underline"
            onClick={() => openInBrowser(i.url!)}
          >
            {i.accession}
            <ExternalLink className="size-3" />
          </button>
        ) : (
          i.accession
        )}
        {onRemove && (
          <button
            type="button"
            title="Remove"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => onRemove(i)}
          >
            <X className="size-3" />
          </button>
        )}
      </Badge>
    ))}
  </span>
)
