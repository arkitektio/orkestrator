import { useMemo } from 'react'
import {
  type ChannelLabellingQuery,
  ChannelEvidence,
  useFluorophoreKindsQuery,
  useStepsOnSampleQuery
} from '../../api/graphql'
import { namedInColumns, sampleDyes, type SampleDye } from '../../lib/fluorophores/sampleDyes'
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
    return new Map<Labelling['channels'][number], Match<SampleDye>>(
      lit.map((channel, place) => [channel, found[place]])
    )
  }, [labelling, recorded, dyes])

  return { dyes, matches, error: error ?? namedError }
}
