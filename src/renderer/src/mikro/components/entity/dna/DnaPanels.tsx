import { useDialog } from '@/core/dialogs/registry'
import { MikroEntity, MikroEntityKind } from '@/core/linkers'
import { Button } from '@/core/ui/button'
import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  BehaviourType,
  type DetailEntityFragment,
  type DetailEntityKindFragment,
  KindCategory,
  useDnaCarriedByQuery,
  useDnaEncodingQuery,
  useKindsDnaQuery
} from '../../../api/graphql'
import { Panel } from '../../knowledge/parts'
import { hasBehaviour, markedColumn } from '../behaviours'
import { GlyphTile, REAGENT_ICON } from '../reagentIcons'
import { DnaCard } from './CassetteView'
import { cassettesOf, type Dna, dnaIn } from './dna'

const DnaTitle = ({ kind }: { kind: Dna['kind'] }) => (
  <MikroEntityKind.DetailLink object={kind} className="inline-flex min-w-0 items-center gap-2 hover:underline">
    <GlyphTile icon={REAGENT_ICON.dna} size="sm" />
    <span className="truncate">{kind.label}</span>
  </MikroEntityKind.DetailLink>
)

const DnaList = ({ dna, note }: { dna: readonly Dna[]; note?: (one: Dna) => ReactNode }) => (
  <div className="grid gap-2 lg:grid-cols-2">
    {dna.map((one) => (
      <DnaCard key={one.kind.id} title={<DnaTitle kind={one.kind} />} note={note?.(one)} cassettes={one.cassettes} />
    ))}
  </div>
)

const AddDna = ({ onClick }: { onClick: () => void }) => (
  <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={onClick}>
    <Plus className="mr-1 h-3 w-3" /> Add DNA
  </Button>
)

/** The lines, viruses and single animals that have this DNA in them. */
const CarriedBy = ({ dna }: { dna: string }) => {
  const { data } = useDnaCarriedByQuery({ variables: { dna } })
  const kinds = data?.kinds.filter(({ id }) => id !== dna) ?? []
  const entities = data?.entities ?? []
  if (kinds.length + entities.length === 0) return null
  return (
    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 px-0.5 text-xs text-muted-foreground">
      In
      {kinds.map((kind) => (
        <MikroEntityKind.DetailLink key={`k${kind.id}`} object={kind} className="text-foreground hover:underline">
          every {kind.label}
        </MikroEntityKind.DetailLink>
      ))}
      {entities.map((entity) => (
        <MikroEntity.DetailLink key={entity.id} object={entity} className="text-foreground hover:underline">
          {entity.name}
        </MikroEntity.DetailLink>
      ))}
    </p>
  )
}

/** Of a protein: the DNA it is made from, itself or as part of a fusion protein. */
const MadeFrom = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const { data } = useDnaEncodingQuery({ variables: { product: kind.id } })
  const dna = (data?.entityKinds ?? []).flatMap((one) => {
    const cassettes = cassettesOf(one).filter(({ product, parts }) => product.id === kind.id || parts.some(({ id }) => id === kind.id))
    return cassettes.length > 0 ? [{ kind: one, cassettes }] : []
  })
  if (dna.length === 0) return null
  return (
    <Panel plain title="Made from" count={dna.length}>
      <DnaList dna={dna} />
    </Panel>
  )
}

/** A kind's place between DNA and protein: what is made from it, which DNA it has in it, or what it is made from. */
export const KindDna = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const { openDialog } = useDialog()
  const codes = hasBehaviour(kind, BehaviourType.Encodes)
  const { data } = useKindsDnaQuery({ variables: { ids: [kind.id] }, skip: !codes && kind.bears.length === 0 })
  const dna = data?.entityKinds.flatMap(dnaIn) ?? []
  const own = dna.find((one) => one.kind.id === kind.id)
  const carried = dna.filter((one) => one !== own)
  return (
    <>
      {own && (
        <Panel plain title="What is made from it">
          <DnaCard cassettes={own.cassettes} />
          <CarriedBy dna={kind.id} />
        </Panel>
      )}
      {carried.length > 0 && (
        <Panel
          plain
          title={`DNA every ${kind.label} has`}
          count={carried.length}
          actions={<AddDna onClick={() => openDialog('adddna', { kind }, { size: 'medium' })} />}
        >
          <DnaList dna={carried} />
        </Panel>
      )}
      {!codes && kind.category !== KindCategory.Specimen && <MadeFrom kind={kind} />}
    </>
  )
}

/** The DNA one animal has: as every one of its kind, and its own. What it is only said to carry is told apart. */
export const EntityDna = ({ entity }: { entity: DetailEntityFragment }) => {
  const { openDialog } = useDialog()
  const column = markedColumn(entity.kind, BehaviourType.Bears)
  const blinded = !!column && entity.withheldAttributes.includes(column)
  const said = column ? (entity.attributes as Record<string, unknown> | null)?.[column] : null
  const carries = Array.isArray(said) ? said.map(String) : []
  const { data } = useKindsDnaQuery({ variables: { ids: [entity.kind.id, ...carries] } })
  if (!data) return null
  const kinds = new Map(data.entityKinds.map((kind) => [kind.id, kind]))
  const every = kinds.get(entity.kind.id)
  const shared = every ? dnaIn(every) : []
  const own = carries.flatMap((id) => kinds.get(id) ?? [])
  const dna = new Map([...shared, ...own.flatMap(dnaIn)].map((one) => [one.kind.id, one]))
  const unknown = own.filter((kind) => dnaIn(kind).length === 0)
  const addable = !!column && !blinded
  if (dna.size === 0 && unknown.length === 0 && !addable) return null
  const isShared = new Set(shared.map(({ kind }) => kind.id))
  return (
    <Panel
      plain
      title="DNA put into it"
      count={dna.size || undefined}
      actions={
        addable && (
          <AddDna
            onClick={() => openDialog('adddna', { entity: { id: entity.id, name: entity.name, column, carries } }, { size: 'medium' })}
          />
        )
      }
    >
      {dna.size > 0 && (
        <DnaList dna={[...dna.values()]} note={({ kind }) => isShared.has(kind.id) && `as every ${entity.kind.label}`} />
      )}
      {unknown.length > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          Carries{' '}
          {unknown.map((kind, i) => (
            <span key={kind.id}>
              {i > 0 && ', '}
              <MikroEntityKind.DetailLink object={kind} className="text-foreground hover:underline">
                {kind.label}
              </MikroEntityKind.DetailLink>
            </span>
          ))}
          . Which DNA it is made from is not on record.
        </p>
      )}
      {dna.size === 0 && unknown.length === 0 && <p className="text-xs text-muted-foreground">None on record.</p>}
    </Panel>
  )
}
