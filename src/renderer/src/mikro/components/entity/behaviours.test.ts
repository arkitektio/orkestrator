import { describe, expect, it } from 'vitest'
import { BehaviourType } from '../../api/graphql'
import { behaviourInputsOf, withBehaviour } from './behaviours'

const target = (id: string, label = id) => ({ id, label, key: id, category: 'OTHER' }) as never

const kind = {
  label: 'Anti-MAP2 (chicken)',
  behaviours: [
    { type: BehaviourType.Binds, target: target('map2', 'MAP2'), excitation: null, emission: null },
    { type: BehaviourType.Bears, target: target('chicken-igg', 'Chicken IgG'), excitation: null, emission: null },
    { type: BehaviourType.Fluoresces, target: null, excitation: '495 nm', emission: '519 nm' }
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

describe('behaviours that give each entity a field', () => {
  const lots = {
    label: 'AAV-hSyn-GFP',
    behaviours: [
      { type: BehaviourType.Bears, target: target('gfp', 'GFP'), excitation: null, emission: null },
      { type: BehaviourType.Expires, target: null, excitation: null, emission: null },
      { type: BehaviourType.Carries, target: null, excitation: null, emission: null }
    ]
  }

  it('are said again, so an edit that replaces the list keeps them', () => {
    expect(behaviourInputsOf(lots)).toEqual([{ bears: 'gfp' }, { expires: true }, { carries: true }])
  })

  it('are added once', () => {
    expect(() => withBehaviour(lots, { expires: true })).toThrow('already expires')
    expect(() => withBehaviour(lots, { carries: true })).toThrow('already carries kinds of its own')
    expect(withBehaviour(kind, { expires: true })).toEqual([...behaviourInputsOf(kind), { expires: true }])
  })
})
