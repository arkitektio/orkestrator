import { describe, expect, it } from 'vitest'
import { type ListRelationFragment } from '../../api/graphql'
import { asSeenFrom, groupRelations, relateTargetFilter, soundsLikeMaking } from './relations'

const end = (id: string, name: string) => ({ id, name, kind: { id: 'k', key: 'cell', label: 'Cell' } })
const relation = (id: string, source: string, target: string, inverseLabel: string | null = 'Receives synapses from'): ListRelationFragment =>
  ({
    id,
    type: { id: 'syn', label: 'Synapses onto', inverseLabel, symmetric: inverseLabel === null, description: null, targets: [] },
    source: end(source, source),
    target: end(target, target),
    sourceFeature: source === 'c12' ? 'ais' : null,
    targetFeature: null,
    event: null,
    createdAt: '2026-12-09T00:00:00Z'
  }) as ListRelationFragment

describe('a relation as either end reads it', () => {
  it('reads its label from the source, its inverse from the target', () => {
    expect(asSeenFrom(relation('r', 'c12', 'c40'), 'c12')).toMatchObject({ label: 'Synapses onto', other: { id: 'c40' }, mine: 'ais' })
    expect(asSeenFrom(relation('r', 'c12', 'c40'), 'c40')).toMatchObject({ label: 'Receives synapses from', other: { id: 'c12' }, theirs: 'ais' })
  })

  it('reads one the same both ways by its label from either end', () => {
    expect(asSeenFrom(relation('r', 'm7', 'm8', null), 'm8').label).toBe('Synapses onto')
  })

  it('groups by how this end reads them', () => {
    const groups = groupRelations([relation('a', 'c12', 'c40'), relation('b', 'c41', 'c12'), relation('c', 'c12', 'c42')], 'c12')
    expect(groups.map(([label, items]) => [label, items.map((i) => i.relation.id)])).toEqual([
      ['Synapses onto', ['a', 'c']],
      ['Receives synapses from', ['b']]
    ])
  })
})

describe('where a one-click relation looks', () => {
  const ais = { id: 'ais-9', sample: { id: 'slice-3' }, subject: { id: 'mouse-12' } }

  it('looks in the whole animal, so a neuron through other slices is found', () => {
    expect(relateTargetFilter(ais, { targets: [{ id: 'neuron' }] })).toEqual({
      kinds: ['neuron'],
      partOf: { entity: 'mouse-12' },
      NOT: { ids: ['ais-9'] }
    })
  })

  it('falls back to the sample, and takes any kind when the type names none', () => {
    expect(relateTargetFilter({ ...ais, subject: null }, { targets: [] }, 'neu')).toEqual({
      partOf: { entity: 'slice-3' },
      search: 'neu',
      NOT: { ids: ['ais-9'] }
    })
  })

  it('looks everywhere for an unplaced structure, never at itself', () => {
    expect(relateTargetFilter({ id: 'ais-9' }, { targets: [] })).toEqual({ NOT: { ids: ['ais-9'] } })
  })
})

describe('a relation label that reads like something happening', () => {
  it('flags makings, which belong in an event, and passes timeless relations', () => {
    for (const label of ['Made from', 'Derived from', 'cut from', 'Extracted out of', 'Product of', 'Became', 'Stained with', 'Originates from'])
      expect(soundsLikeMaking(label), label).toBe(true)
    for (const label of ['Synapses onto', 'Littermate of', 'Projects to', 'Adjacent to', 'Binds', '', null])
      expect(soundsLikeMaking(label), String(label)).toBe(false)
  })
})
