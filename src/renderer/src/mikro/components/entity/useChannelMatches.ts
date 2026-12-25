import { useMemo } from 'react'
import {
  type ChannelLabellingQuery,
  ChannelEvidence,
  useChannelLabellingQuery,
  useFluorophoreKindsQuery,
  useStepsOnSampleQuery
} from '../../api/graphql'
import { namedInColumns, sampleDyes, type SampleDye } from '../../lib/fluorophores/sampleDyes'
import { channelLight } from '../../lib/fluorophores/channelLight'
import { workedOutName } from '../../lib/fluorophores/channelName'
import { matched, type Match } from '../../lib/fluorophores/match'
import { useKeptSpectra } from '../../lib/fluorophores/useKeptSpectra'
import { useDatasetRecording } from '../../lib/recording/useRecording'

type Labelling = ChannelLabellingQuery['channelLabelling']
type Whole = { id: string; partOf?: Whole | null }

const upFrom = (one: Whole): string[] => [one.id, ...(one.partOf ? upFrom(one.partOf) : [])]

/** What a person said a channel detects. Mikro's own guesses are not among it. */
export const saidOf = ({ fluorophores }: Labelling['channels'][number]) =>
  fluorophores.filter(({ source }) => source === ChannelEvidence.Asserted)

/** Which fluorophore in the sample each channel shows, by the light it was recorded with. */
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

  const acquiredAt = labelling?.acquiredAt
  const steps = useMemo(() => (data ? [...data.sample, ...data.origins] : null), [data])
  const ids = useMemo(() => (steps ? namedInColumns(steps, acquiredAt) : []), [steps, acquiredAt])
  const { data: named, error: namedError } = useFluorophoreKindsQuery({
    variables: { ids },
    skip: ids.length === 0
  })
  const dyes = useMemo(() => {
    // Without all of them another one could look clear.
    if (!steps || (ids.length > 0 && !named)) return null
    const kinds = new Map(named?.entityKinds.map((kind) => [kind.id, kind] as const))
    return sampleDyes(steps, acquiredAt, spectra, kinds)
  }, [steps, ids, named, acquiredAt, spectra])
  const lights = useMemo(
    () =>
      new Map(
        (labelling?.channels ?? []).map((channel) => [
          channel,
          channelLight(recorded, channel.index ?? null, channel.spectrum)
        ])
      ),
    [labelling, recorded]
  )
  const matches = useMemo(() => {
    const channels = labelling?.channels ?? []
    const lit = channels.filter(({ transmitted }) => !transmitted)
    const found = matched(
      lit.map((channel) => ({
        index: channel.index ?? null,
        name: channel.name ?? null,
        light: lights.get(channel) ?? null
      })),
      dyes ?? [],
      new Map(
        lit.flatMap((channel, place) => {
          const said = saidOf(channel)
          return said.length > 0 ? [[place, said.map(({ kind }) => kind.id)] as const] : []
        })
      )
    )
    return new Map<Labelling['channels'][number], Match<SampleDye>>(
      lit.map((channel, place) => [channel, found[place]])
    )
  }, [labelling, lights, dyes])

  return { dyes, matches, lights, error: error ?? namedError }
}

/**
 * What each channel of a dataset is called by what is on record, by its index
 * (null: the picture has no channels). A fluorophore is only named when it is in
 * the sample, whatever a person said the channel detects.
 */
export const useWorkedOutNames = (dataset: string): ReadonlyMap<number | null, string> => {
  const { data } = useChannelLabellingQuery({ variables: { dataset }, fetchPolicy: 'cache-first' })
  const labelling = data?.channelLabelling
  const { dyes, matches, lights } = useChannelMatches(dataset, labelling)
  return useMemo(
    () =>
      new Map(
        (labelling?.channels ?? []).flatMap((channel) => {
          const said = new Set(saidOf(channel).map(({ kind }) => kind.id))
          const matching = matches.get(channel)?.shows?.dye
          const shown = matching ? [matching] : (dyes ?? []).filter(({ id }) => said.has(id))
          const name = workedOutName(
            shown.map(({ label }) => label),
            lights.get(channel) ?? null
          )
          return name ? [[channel.index ?? null, name] as const] : []
        })
      ),
    [labelling, dyes, matches, lights]
  )
}
