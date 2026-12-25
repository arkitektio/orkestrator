// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { BehaviourType, type DnaCarrierFragment } from '../../../api/graphql'
import { carriesWith } from '../../../forms/entity/AddDnaForm'
import { dnaIn, dnaName, madeBy } from './dna'

const ref = (id: string) => ({ id, key: id, label: id, category: 'STRUCTURE' })
const glow = (id: string, emission: string) => ({ ...ref(id), behaviours: [{ id, type: BehaviourType.Fluoresces, emission }], bears: [] })
const plain = (id: string) => ({ ...ref(id), behaviours: [], bears: [] })
const dna = (id: string, target: object, promoter: object | null = null, needs: object[] = []) => ({
  ...ref(id),
  behaviours: [{ id: `${id}-1`, type: BehaviourType.Encodes, target, promoter, needs }],
  bears: []
})
const fusion = { ...plain('AnkG-GFP'), bears: [plain('Ankyrin-G'), glow('GFP', '507 nm')] }

describe('dnaIn', () => {
  it('finds the DNA a line carries, and takes a fusion protein apart', () => {
    const line = { ...plain('Line'), bears: [dna('AnkG-GFP DNA', fusion), dna('Camk2a-Cre', plain('Cre'), ref('Camk2a')), glow('YFP', '527 nm')] }
    const found = dnaIn(line as unknown as DnaCarrierFragment)
    expect(found.map(({ kind }) => kind.label)).toEqual(['AnkG-GFP DNA', 'Camk2a-Cre'])
    expect(found[0].cassettes[0].parts.map(({ label, emission }) => [label, emission && Math.round(emission)])).toEqual([
      ['Ankyrin-G', null],
      ['GFP', 507]
    ])
    expect(dnaName(found[1].cassettes)).toBe('Camk2a-Cre')
  })
})

describe('carriesWith', () => {
  it('puts the DNA in the place of the protein it makes, and keeps the rest', () => {
    const makes = madeBy(dnaIn(dna('AnkG-GFP DNA', fusion) as unknown as DnaCarrierFragment))
    expect(carriesWith(['GFP', 'other'], 'dna', makes)).toEqual(['other', 'dna'])
    expect(carriesWith(['GFP', 'dna'], 'dna', new Set())).toEqual(['GFP', 'dna'])
  })
})
