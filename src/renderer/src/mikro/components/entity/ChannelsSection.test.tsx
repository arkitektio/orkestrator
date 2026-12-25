// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChannelEvidence } from '../../api/graphql'
import { CONFOCAL } from '../recorded/recorded.fixtures'
import { ChannelsSection } from './ChannelsSection'

const state = vi.hoisted(() => ({ labelling: {} as unknown, steps: {} as unknown, create: vi.fn() }))

vi.mock('../../api/graphql', async (original) => ({
  ...(await original<object>()),
  useChannelLabellingQuery: () => ({ data: { channelLabelling: state.labelling } }),
  useStepsOnSampleQuery: () => ({ data: state.steps }),
  useFluorophoreKindsQuery: () => ({}),
  useCreateClassMentionMutation: () => [state.create],
  useEnsureEntityKindMutation: () => [vi.fn()]
}))
vi.mock('../../lib/recording/useRecording', () => ({ useDatasetRecording: () => CONFOCAL }))
vi.mock('./mentionTargets', () => ({ resolveSource: async () => ({ anchor: 'a' }) }))
vi.mock('@/mikro/api/funcs', () => ({ useMikro: () => ({}) }))
vi.mock('@/core/linkers', () => {
  const link = { DetailLink: ({ children }: { children: ReactNode }) => <a>{children}</a> }
  return { MikroEntity: link, MikroEntityKind: link, MikroEvent: link }
})

const glow = (label: string, excitation: string, emission: string) => ({
  id: label,
  key: label,
  label,
  category: 'REAGENT',
  identifiers: [],
  behaviours: [{ type: 'FLUORESCES', excitation, emission }]
})
const channel = (index: number) => ({
  index,
  name: `Channel ${index}`,
  transmitted: false,
  candidates: [],
  shows: [],
  // Mikro's own guess, of a dye nobody put on.
  fluorophores: [{ kind: glow('GFP', '488 nm', '507 nm'), source: ChannelEvidence.Name }]
})

beforeEach(() => {
  state.create.mockReset()
  state.labelling = { acquiredAt: null, entities: [{ id: 's', name: 'Slice' }], channels: [channel(0), channel(1)] }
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
                { direction: 'IN', entity: { id: 'd', name: 'Lot', kind: glow('DAPI', '358 nm', '461 nm') } },
                {
                  direction: 'IN',
                  entity: {
                    id: 'ab',
                    name: 'Lot',
                    kind: { id: 'ab', key: 'ab', label: 'goat anti-rabbit', bears: [glow('A568', '578 nm', '603 nm')] }
                  }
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
  it('says which dye put on the sample each channel shows, and why, and keeps it when confirmed', async () => {
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText('DAPI')).toBeTruthy()
    expect(screen.getByText('A568')).toBeTruthy()
    expect(screen.queryByText('GFP')).toBeNull()
    expect(screen.getByText(/561 nm laser excites it at \d+% of its best/)).toBeTruthy()
    expect(screen.getByText(/put on with goat anti-rabbit/)).toBeTruthy()

    fireEvent.click(screen.getAllByRole('button', { name: 'Confirm' })[1])
    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith({
        variables: { input: { verb: 'DETECTS', kind: 'A568', source: { anchor: 'a' } } }
      })
    )
  })
  it('says so when no step put a dye on', () => {
    state.steps = { origins: [], sample: [] }
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText(/Nothing fluorescent is on record/)).toBeTruthy()
  })
})
