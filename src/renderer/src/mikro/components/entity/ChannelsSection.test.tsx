// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChannelEvidence } from '../../api/graphql'
import { ChannelsSection } from './ChannelsSection'

const state = vi.hoisted(() => ({ labelling: {} as unknown, steps: {} as unknown, create: vi.fn() }))

vi.mock('../../api/graphql', async (original) => ({
  ...(await original<object>()),
  useChannelLabellingQuery: () => ({ data: { channelLabelling: state.labelling } }),
  useStepsOnSampleQuery: () => ({ data: state.steps }),
  useFluorophoreKindsQuery: () => ({}),
  useKindCurvesQuery: () => ({}),
  useCreateClassMentionMutation: () => [state.create],
  useEnsureEntityKindMutation: () => [vi.fn()]
}))
vi.mock('./mentionTargets', () => ({ resolveSource: async () => ({ anchor: 'a' }) }))
vi.mock('@/mikro/api/funcs', () => ({ useMikro: () => ({}) }))
vi.mock('@/core/linkers', () => {
  const link = { DetailLink: ({ children }: { children: ReactNode }) => <a>{children}</a> }
  return { MikroEntity: link, MikroEntityKind: link, MikroEvent: link }
})

const glow = (label: string) => ({
  id: label,
  key: label,
  label,
  category: 'REAGENT',
  identifiers: [],
  behaviours: [{ type: 'FLUORESCES' }]
})
const channel = (index: number, more: object) => ({
  index,
  name: `Channel ${index}`,
  transmitted: false,
  candidates: [],
  shows: [],
  fluorophores: [],
  ...more
})

beforeEach(() => {
  state.create.mockReset()
  state.labelling = { acquiredAt: null, entities: [{ id: 's', name: 'Slice' }], channels: [
      channel(0, { candidates: [glow('DAPI'), glow('Hoechst')] }),
      channel(1, { fluorophores: [{ kind: glow('A568'), source: ChannelEvidence.Spectrum, reason: 'The 561 nm laser excites it', onSample: true }] })
    ]
  }
  state.steps = {
    origins: [],
    sample: [
      {
        id: 's',
        name: 'Slice',
        kind: { id: 'k', key: 'Slice', label: 'Slice' },
        history: [
          {
            event: {
              id: 'e',
              category: 'PROCEDURE',
              start: '2026-01-01T00:00:00Z',
              protocol: { id: 'p', name: 'Staining' },
              participants: [
                { direction: 'IN', kind: glow('DAPI'), entity: null },
                {
                  direction: 'IN',
                  kind: { id: 'ab', key: 'ab', label: 'goat anti-rabbit', bears: [glow('A568')] },
                  entity: { id: 'lot', name: 'Lot' }
                }
              ]
            }
          }
        ]
      }
    ]
  }
})

describe('ChannelsSection', () => {
  it('says which dye a channel shows, why and how it got there, and keeps it when confirmed', async () => {
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText('The 561 nm laser excites it')).toBeTruthy()
    expect(screen.getByText(/put on with goat anti-rabbit/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith({
        variables: { input: { verb: 'DETECTS', kind: 'A568', source: { anchor: 'a' } } }
      })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hoechst' }))
    await waitFor(() => expect(state.create).toHaveBeenCalledTimes(2))
  })
  it('says so when no step put a dye on', () => {
    state.steps = { origins: [], sample: [] }
    state.labelling = { ...(state.labelling as object), channels: [channel(0, {})] }
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText(/Nothing fluorescent is on record/)).toBeTruthy()
  })
})
