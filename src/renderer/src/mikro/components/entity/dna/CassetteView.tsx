import { MikroEntityKind } from '@/core/linkers'
import { cn } from '@/core/util/utils'
import { Fragment, type ReactNode } from 'react'
import type { KindRefFragment } from '../../../api/graphql'
import { type Cassette, type Part, partColor } from './dna'

const KindName = ({ kind, plain, className }: { kind: { id: string; label: string }; plain?: boolean; className?: string }) =>
  plain ? (
    <span className={className}>{kind.label}</span>
  ) : (
    <MikroEntityKind.DetailLink object={kind} className={cn('hover:underline', className)}>
      {kind.label}
    </MikroEntityKind.DetailLink>
  )

/** The bent arrow a promoter is drawn as on every plasmid map, standing on the strand. */
const PromoterArrow = ({ known }: { known: boolean }) => (
  <svg
    viewBox="0 0 28 22"
    className={cn('h-[22px] w-7 shrink-0', known ? 'text-foreground/80' : 'text-muted-foreground/60')}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeDasharray={known ? undefined : '3 3'}
    aria-hidden
  >
    <path d="M4 21V7h18" />
    <path d="m18 3 4 4-4 4" strokeDasharray="none" />
  </svg>
)

/** A gene as a block pointing the way it is read; in the colour it glows, if it does. */
const Gene = ({ part, last, plain }: { part: Part; last: boolean; plain?: boolean }) => {
  const color = partColor(part)
  return (
    <div
      title={part.emission === null ? part.label : `${part.label}: fluoresces at ${Math.round(part.emission)} nm`}
      className={cn('flex h-9 min-w-16 items-center py-1 pl-3 text-xs font-medium', last ? 'pr-6' : 'pr-3', color === null && 'bg-muted-foreground/20')}
      style={{
        ...(color !== null && { background: `color-mix(in oklab, ${color} 45%, var(--background))` }),
        ...(last && { clipPath: 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)' })
      }}
    >
      <KindName kind={part} plain={plain} className="whitespace-nowrap" />
    </div>
  )
}

const Names = ({ kinds, plain }: { kinds: readonly KindRefFragment[]; plain?: boolean }) => (
  <>
    {kinds.map((kind, i) => (
      <Fragment key={kind.id}>
        {i > 0 && (i === kinds.length - 1 ? ' and ' : ', ')}
        <KindName kind={kind} plain={plain} className="text-foreground" />
      </Fragment>
    ))}
  </>
)

/**
 * One product of a stretch of DNA, drawn as on a plasmid map: the promoter, then
 * what is made, on the strand. `plain` has no links, for a form's preview.
 */
export const CassetteView = ({ cassette: { product, parts, promoter, needs }, plain }: { cassette: Cassette; plain?: boolean }) => {
  const fusion = parts.length > 1
  const glows = parts.flatMap(({ emission }) => (emission === null ? [] : [`${Math.round(emission)} nm`]))
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="overflow-x-auto pb-1">
        <div className="relative inline-flex min-w-full items-end gap-1 pt-1">
          {/* The strand, behind everything. */}
          <span className="absolute inset-x-0 bottom-[17px] h-0.5 bg-muted-foreground/40" aria-hidden />
          <div className="relative ml-3 flex flex-col items-start pb-[18px]">
            <span className="pl-1 text-xs leading-tight">
              {promoter ? (
                <KindName kind={promoter} plain={plain} className="whitespace-nowrap font-medium" />
              ) : (
                <span className="whitespace-nowrap text-muted-foreground" title="Not known, or that of the gene it was put into">
                  promoter not said
                </span>
              )}
            </span>
            <PromoterArrow known={promoter !== null} />
          </div>
          <div
            className="relative mr-6 flex gap-px bg-background"
            title={fusion ? 'One fusion protein. In which order its parts come is not recorded.' : undefined}
          >
            {parts.map((part, i) => (
              <Gene key={part.id} part={part} last={i === parts.length - 1} plain={plain} />
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Makes <KindName kind={product} plain={plain} className="text-foreground" />
        {fusion && ', a fusion protein'}
        {glows.length > 0 && `, fluorescing at ${glows.join(' and ')}`}
        {needs.length > 0 && (
          <>
            . Built to need <Names kinds={needs} plain={plain} />
          </>
        )}
        .
      </p>
    </div>
  )
}

/** A stretch of DNA by name, and each of its products. */
export const DnaCard = ({
  title,
  note,
  cassettes,
  plain
}: {
  title?: ReactNode
  note?: ReactNode
  cassettes: readonly Cassette[]
  plain?: boolean
}) => (
  <div className="grid min-w-0 gap-2 rounded-lg border border-border/60 bg-background/60 p-3">
    {title && (
      <div className="flex items-baseline justify-between gap-2 text-sm font-medium">
        {title}
        {note && <span className="text-xs font-normal text-muted-foreground">{note}</span>}
      </div>
    )}
    {cassettes.map((cassette) => (
      <CassetteView key={cassette.id} cassette={cassette} plain={plain} />
    ))}
  </div>
)
