// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChannelEvidence } from '../../api/graphql'
import { ChannelsSection } from './ChannelsSection'

const state = vi.hoisted(() => ({ labelling: {} as unknown, create: vi.fn() }))

vi.mock('../../api/graphql', async (original) => ({
  ...(await original<object>()),
  useChannelLabellingQuery: () => ({ data: { channelLabelling: state.labelling } }),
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
  state.labelling = { acquiredAt: null, entities: [{ id: 's', name: 'Slice' }], dyes: [], channels: [
      channel(0, { candidates: [glow('DAPI'), glow('Hoechst')] }),
      channel(1, { fluorophores: [{ kind: glow('A568'), source: ChannelEvidence.Spectrum, reason: 'The 561 nm laser excites it', onSample: true }] })
    ]
  }
})

describe('ChannelsSection', () => {
  it('says which dye a channel shows, why, and keeps it when confirmed', async () => {
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText('The 561 nm laser excites it')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith({
        variables: { input: { verb: 'DETECTS', kind: 'A568', source: { anchor: 'a' } } }
      })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hoechst' }))
    await waitFor(() => expect(state.create).toHaveBeenCalledTimes(2))
  })
  it('says so when no channel is matched', () => {
    state.labelling = { ...(state.labelling as object), channels: [channel(0, {})] }
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText('Nothing fluorescent is on record for the sample.')).toBeTruthy()
  })
  it('tells a dye that fits no channel from none, and says how it got there', () => {
    const dyes = [{ kind: glow('YFP'), carriedBy: [{ id: 'm', name: 'Mouse 7' }], events: [] }]
    state.labelling = { ...(state.labelling as object), channels: [channel(0, {})], dyes }
    render(<ChannelsSection identifier="@mikro/arraydataset" object={{ id: 'd' }} />)
    expect(screen.getByText(/fits the light of these channels/)).toBeTruthy()
    expect(screen.getByText('YFP: carried by Mouse 7')).toBeTruthy()
  })
})
