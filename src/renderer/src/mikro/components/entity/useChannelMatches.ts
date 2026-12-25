import { useMemo } from 'react'
import { type ChannelLabellingQuery, ChannelEvidence, useStepsOnSampleQuery } from '../../api/graphql'
import { appliedDyes, type AppliedDye } from '../../lib/fluorophores/appliedDyes'
import { channelLight } from '../../lib/fluorophores/channelLight'
import { matched, type Match } from '../../lib/fluorophores/match'
import { useKeptSpectra } from '../../lib/fluorophores/useKeptSpectra'
import { useDatasetRecording } from '../../lib/recording/useRecording'

type Labelling = ChannelLabellingQuery['channelLabelling']
type Whole = { id: string; partOf?: Whole | null }

const upFrom = (one: Whole): string[] => [one.id, ...(one.partOf ? upFrom(one.partOf) : [])]

/** What a person said a channel detects. Mikro's own guesses are not among it. */
export const saidOf = ({ fluorophores }: Labelling['channels'][number]) =>
  fluorophores.filter(({ source }) => source === ChannelEvidence.Asserted)

/** Which dye put on the sample each channel shows, by the light it was recorded with. */
export const useChannelMatches = (dataset: string, labelling: Labelling | undefined) => {
  const samples = useMemo(
    () => [...new Set((labelling?.entities ?? []).flatMap((entity) => upFrom(entity)))],
    [labelling]
  )
  const { data, error } = useStepsOnSampleQuery({
    variables: { entities: samples },
    skip: samples.length === 0
  })
  const recorded = useDatasetRecording(dataset)
  const { spectra } = useKeptSpectra()

  const dyes = useMemo(
    () =>
      data ? appliedDyes([...data.sample, ...data.origins], labelling?.acquiredAt, spectra) : null,
    [data, labelling, spectra]
  )
  const matches = useMemo(() => {
    const channels = labelling?.channels ?? []
    const lit = channels.filter(({ transmitted }) => !transmitted)
    const found = matched(
      lit.map(({ index, name, spectrum }) => ({
        index: index ?? null,
        name: name ?? null,
        light: channelLight(recorded, index ?? null, spectrum)
      })),
      dyes ?? [],
      new Map(
        lit.flatMap((channel, place) => {
          const said = saidOf(channel)
          return said.length > 0 ? [[place, said.map(({ kind }) => kind.id)] as const] : []
        })
      )
    )
    return new Map<Labelling['channels'][number], Match<AppliedDye>>(
      lit.map((channel, place) => [channel, found[place]])
    )
  }, [labelling, recorded, dyes])

  return { dyes, matches, error }
}
