import { Input } from '@/core/ui/input'
import { cn } from '@/core/util/utils'
import { openInBrowser } from '@/core/util/openInBrowser'
import { ExternalLink, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { KindSource, type LookupKindsQuery, useLookupKindsLazyQuery } from '../../api/graphql'

export type KindCandidate = LookupKindsQuery['lookupKinds'][number]

export const SOURCE_LABELS: Record<KindSource, { label: string; hint: string }> = {
  [KindSource.Pubchem]: { label: 'PubChem', hint: 'molecules, dyes, drugs' },
  [KindSource.Uniprot]: { label: 'UniProt', hint: 'proteins, antigens' },
  [KindSource.Fpbase]: { label: 'FPbase', hint: 'fluorescent proteins, dyes' },
  [KindSource.AntibodyRegistry]: { label: 'Antibody Registry', hint: 'antibodies (RRID)' }
}

/** What an entry brings, in one line: formula, organism, host → target, peaks. */
const factsOf = (c: KindCandidate) =>
  [
    c.formula,
    c.organism,
    c.host && `raised in ${c.host}`,
    c.target && `against ${c.target}`,
    c.conjugate && c.conjugate.toLowerCase() !== 'unconjugated' && c.conjugate,
    c.emissionPeak && `${c.excitationPeak ?? '?'} → ${c.emissionPeak}`
  ]
    .filter(Boolean)
    .join(' · ')

/** Search public databases (through mikro) and pick an entry: its name, structure, peaks or antibody facts fill the form. */
export const KindLookup = ({
  sources,
  onPick
}: {
  sources: KindSource[]
  onPick: (candidate: KindCandidate) => void
}) => {
  const [chosen, setSource] = useState(sources[0])
  const source = sources.includes(chosen) ? chosen : sources[0]
  const [search, setSearch] = useState('')
  const [lookup, { data, loading, error }] = useLookupKindsLazyQuery()
  useEffect(() => {
    if (search.trim().length < 2) return
    const timer = setTimeout(() => lookup({ variables: { database: source, search: search.trim() } }), 400)
    return () => clearTimeout(timer)
  }, [source, search, lookup])
  const found = search.trim().length >= 2 ? (data?.lookupKinds ?? []) : []
  return (
    <div className="grid gap-2 rounded-md border border-dashed p-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-muted-foreground">Find in</span>
        {sources.map((s) => (
          <button
            key={s}
            type="button"
            title={SOURCE_LABELS[s].hint}
            onClick={() => setSource(s)}
            className={cn(
              'rounded-full border px-2 py-0.5 text-xs hover:bg-muted/60',
              s === source && 'border-primary bg-primary/10'
            )}
          >
            {SOURCE_LABELS[s].label}
          </button>
        ))}
      </div>
      <div className="relative">
        <Input
          className="h-8 pr-7"
          placeholder={`Search ${SOURCE_LABELS[source].label} (${SOURCE_LABELS[source].hint})`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {loading && (
          <Loader2 className="absolute right-2 top-2 size-4 animate-spin text-muted-foreground" />
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error.message}</p>}
      {found.length > 0 && (
        <ul className="grid max-h-56 gap-0.5 overflow-y-auto">
          {found.map((c) => (
            <li key={`${c.source}:${c.accession}`} className="flex items-start gap-1">
              <button
                type="button"
                onClick={() => {
                  onPick(c)
                  setSearch('')
                }}
                className="min-w-0 flex-1 rounded px-2 py-1 text-left text-sm hover:bg-muted/60"
              >
                <div className="truncate font-medium">{c.label}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {[c.description, factsOf(c)].filter(Boolean).join(' · ')}
                </div>
              </button>
              <button
                type="button"
                title={`Open ${c.accession} in ${SOURCE_LABELS[c.source].label}`}
                onClick={() => openInBrowser(c.url)}
                className="mt-1 rounded p-1 text-muted-foreground hover:bg-muted/60"
              >
                <ExternalLink className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && search.trim().length >= 2 && data && found.length === 0 && (
        <p className="text-xs text-muted-foreground">Nothing found.</p>
      )}
    </div>
  )
}
