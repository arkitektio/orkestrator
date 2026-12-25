import { describe, expect, it } from 'vitest'
import { BarcodeSymbology, BehaviourType } from '../../api/graphql'
import { behaviourInputsOf, eachRelations, keptInputsOf, markedColumn, withBehaviour } from './behaviours'

const target = (id: string, label = id) => ({ id, label, key: id, category: 'OTHER' }) as never
const fact = { perEntity: false, attribute: null, expiresOn: null }
const each = (type: BehaviourType, attribute: string) => ({ type, target: null, excitation: null, emission: null, perEntity: true, attribute, expiresOn: null })

const kind = {
  label: 'Anti-MAP2 (chicken)',
  behaviours: [
    { type: BehaviourType.Binds, target: target('map2', 'MAP2'), excitation: null, emission: null, ...fact },
    { type: BehaviourType.Bears, target: target('chicken-igg', 'Chicken IgG'), excitation: null, emission: null, ...fact },
    { type: BehaviourType.Fluoresces, target: null, excitation: '495 nm', emission: '519 nm', ...fact }
  ]
}

describe('behaviourInputsOf', () => {
  it('says every behaviour again, as its input', () => {
    expect(behaviourInputsOf(kind)).toEqual([
      { binds: 'map2' },
      { bears: 'chicken-igg' },
      { fluoresces: { emission: '519 nm', excitation: '495 nm' } }
    ])
  })
})

describe('withBehaviour', () => {
  it('keeps what it does and adds one more', () => {
    expect(withBehaviour(kind, { binds: 'tubulin' })).toEqual([...behaviourInputsOf(kind), { binds: 'tubulin' }])
  })

  it('refuses one it already has, by target and kind of bond', () => {
    expect(() => withBehaviour(kind, { binds: 'map2' })).toThrow('already binds MAP2')
    expect(() => withBehaviour(kind, { fluoresces: { emission: '519 nm', excitation: '495 nm' } })).toThrow('already fluoresces at 519 nm')
    // Carrying what it binds is something else.
    expect(withBehaviour(kind, { bears: 'map2' })).toHaveLength(4)
  })
})

describe('behaviours different for each entity', () => {
  const lots = {
    label: 'AAV-hSyn-GFP',
    behaviours: [
      { type: BehaviourType.Bears, target: target('gfp', 'GFP'), excitation: null, emission: null, ...fact },
      each(BehaviourType.Expires, 'best_before'),
      each(BehaviourType.Bears, 'reporters')
    ]
  }

  it('are said again with the column they mark, so an edit that replaces the list keeps them', () => {
    expect(behaviourInputsOf(lots)).toEqual([
      { bears: 'gfp' },
      { each: { type: BehaviourType.Expires, attribute: 'best_before' } },
      { each: { type: BehaviourType.Bears, attribute: 'reporters' } }
    ])
    expect(keptInputsOf(lots)).toEqual(behaviourInputsOf(lots).slice(1))
  })

  it('are added once for each type, apart from the same for every one', () => {
    expect(() => withBehaviour(lots, { each: { type: BehaviourType.Expires } })).toThrow('already expires each its own (in best_before)')
    expect(withBehaviour(lots, { bears: 'rfp' })).toHaveLength(4)
    expect(withBehaviour(kind, { expires: '2027-01-01' })).toEqual([...behaviourInputsOf(kind), { expires: '2027-01-01' }])
  })

  it('names the column each one holds its own in', () => {
    expect(markedColumn(lots, BehaviourType.Expires)).toBe('best_before')
    expect(markedColumn(lots, BehaviourType.Fluoresces)).toBeUndefined()
  })
})

describe('relations', () => {
  const synapses = { id: 'syn', label: 'Synapses onto' }
  const cells = {
    label: 'Cell',
    behaviours: [
      { type: BehaviourType.Relates, target: null, excitation: null, emission: null, perEntity: true, attribute: null, expiresOn: null, relation: synapses },
      { type: BehaviourType.Relates, target: target('dcn', 'DCN'), excitation: null, emission: null, perEntity: false, attribute: null, expiresOn: null, relation: { id: 'proj', label: 'Projects to' } }
    ]
  }

  it('are said again: each its own by type, the same for every one with its kind', () => {
    expect(behaviourInputsOf(cells)).toEqual([
      { each: { type: BehaviourType.Relates, relation: 'syn' } },
      { relates: { relation: 'proj', target: 'dcn' } }
    ])
  })

  it('are added once per relation type and target', () => {
    expect(() => withBehaviour(cells, { each: { type: BehaviourType.Relates, relation: 'syn' } })).toThrow('already synapses onto entities of each its own')
    expect(() => withBehaviour(cells, { relates: { relation: 'proj', target: 'dcn' } })).toThrow('already projects to DCN')
    expect(withBehaviour(cells, { relates: { relation: 'proj', target: 'vn' } })).toHaveLength(3)
  })

  it('are kept by the reagent form, which rewrites only binds, bears and peaks', () => {
    expect(keptInputsOf(cells)).toEqual(behaviourInputsOf(cells))
  })

  it('name the types each entity relates by of its own', () => {
    expect(eachRelations(cells)).toEqual([synapses])
  })
})

describe('barcodes', () => {
  const tubes = {
    label: 'Tube',
    behaviours: [
      { type: BehaviourType.Binds, target: target('map2', 'MAP2'), excitation: null, emission: null, ...fact },
      { type: BehaviourType.Barcoded, target: null, excitation: null, emission: null, barcodeSymbology: BarcodeSymbology.Qr, ...fact }
    ]
  }

  it('stay when an edit replaces the list', () => {
    expect(behaviourInputsOf(tubes)).toEqual([{ binds: 'map2' }, { barcoded: { symbology: BarcodeSymbology.Qr } }])
    expect(keptInputsOf(tubes)).toEqual([{ barcoded: { symbology: BarcodeSymbology.Qr } }])
    expect(withBehaviour(tubes, { binds: 'tubulin' })).toContainEqual({ barcoded: { symbology: BarcodeSymbology.Qr } })
  })

  it('are said once', () => {
    expect(() => withBehaviour(tubes, { barcoded: { symbology: BarcodeSymbology.DataMatrix } })).toThrow('already has barcodes')
  })
})

describe('what DNA encodes', () => {
  const encodes = (product: string, promoter?: string, ...needs: string[]) => ({
    type: BehaviourType.Encodes, target: target(product), promoter: promoter ? { id: promoter } : null, needs: needs.map((id) => ({ id })), excitation: null, emission: null, ...fact
  })
  const dna = { label: 'Ai14', behaviours: [encodes('tdTomato', 'CAG', 'Cre')] }
  const said = { encodes: { product: 'tdTomato', promoter: 'CAG', needs: ['Cre'] } }

  it('stays when an edit replaces the list', () => {
    expect(behaviourInputsOf(dna)).toEqual([said])
    expect(keptInputsOf(dna)).toEqual([said])
  })

  it('is said once for each promoter', () => {
    expect(() => withBehaviour(dna, { encodes: { product: 'tdTomato', promoter: 'CAG' } })).toThrow('already encodes tdTomato')
    expect(withBehaviour(dna, { encodes: { product: 'tdTomato' } })).toHaveLength(2)
  })
})
