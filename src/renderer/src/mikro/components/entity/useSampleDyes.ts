import { useMemo } from 'react'
import {
  type ChannelLabellingQuery,
  ChannelEvidence,
  useChannelLabellingQuery,
  useFluorophoreKindsQuery,
  useStepsOnSampleQuery
} from '../../api/graphql'
import { channelLight } from '../../lib/fluorophores/channelLight'
import { workedOutName } from '../../lib/fluorophores/channelName'
import { namedInColumns, sampleDyes } from '../../lib/fluorophores/sampleDyes'
import { useDatasetRecording } from '../../lib/recording/useRecording'

type Labelling = ChannelLabellingQuery['channelLabelling']
type Whole = { id: string; partOf?: Whole | null }

const upFrom = (one: Whole): string[] => [one.id, ...(one.partOf ? upFrom(one.partOf) : [])]

/** The fluorophores in the sample, each with how it came to be there. Null until all is read. */
export const useSampleDyes = (labelling: Labelling | undefined) => {
  const samples = useMemo(
    () => [...new Set((labelling?.entities ?? []).flatMap((entity) => upFrom(entity)))],
    [labelling]
  )
  const { data, error } = useStepsOnSampleQuery({
    variables: { entities: samples },
    skip: samples.length === 0
  })
  const acquiredAt = labelling?.acquiredAt
  const steps = useMemo(() => (data ? [...data.sample, ...data.origins] : null), [data])
  const ids = useMemo(() => (steps ? namedInColumns(steps, acquiredAt) : []), [steps, acquiredAt])
  const { data: named, error: namedError } = useFluorophoreKindsQuery({
    variables: { ids },
    skip: ids.length === 0
  })
  const dyes = useMemo(() => {
    if (!steps || (ids.length > 0 && !named)) return null
    const kinds = new Map(named?.entityKinds.map((kind) => [kind.id, kind] as const))
    return sampleDyes(steps, acquiredAt, kinds)
  }, [steps, ids, named, acquiredAt])
  return { dyes, error: error ?? namedError }
}

/**
 * What each channel of a dataset is called by what is on record, by its index
 * (null: the picture has no channels). A fluorophore is only named when it is on
 * the sample, whatever a person said the channel detects.
 */
export const useWorkedOutNames = (dataset: string): ReadonlyMap<number | null, string> => {
  const { data } = useChannelLabellingQuery({ variables: { dataset }, fetchPolicy: 'cache-first' })
  const channels = data?.channelLabelling.channels
  const recorded = useDatasetRecording(dataset)
  return useMemo(
    () =>
      new Map(
        (channels ?? []).flatMap(({ index, transmitted, fluorophores }) => {
          const shown = fluorophores.filter(
            ({ onSample, source }) => onSample && (!transmitted || source === ChannelEvidence.Asserted)
          )
          const name = workedOutName(
            shown.map(({ kind }) => kind.label),
            channelLight(recorded, index ?? null)
          )
          return name ? [[index ?? null, name] as const] : []
        })
      ),
    [channels, recorded]
  )
}
