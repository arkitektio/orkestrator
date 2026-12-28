import { reportError } from '@/core/notify'
import { Button } from '@/core/ui/button'
import { Input } from '@/core/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/core/ui/popover'
import { Download, Loader2 } from 'lucide-react'
import { useState } from 'react'
import type { Curve, FpbaseEntry } from '../../../../../main/fpbase/protocol'
import {
  BehaviourType,
  type KindCurvesQuery,
  KindSource,
  useEnsureEntityKindMutation,
  useKindCurvesQuery
} from '../../api/graphql'

/** Null outside the desktop app: FPbase answers no other website's pages. */
const fpbase = () => window.api?.fpbase ?? null

type Dye = KindCurvesQuery['entityKinds'][number]

/** A dye whose whole spectrum is not on record, its peaks, and its entry in FPbase, as mikro has them. */
type Bare = Dye & { accession: string | null; peaks: { excitation?: string; emission: string } }

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The one entry a dye's name leaves no doubt about. */
export const surelyIs = (
  dye: Pick<Dye, 'label'>,
  found: readonly FpbaseEntry[]
): FpbaseEntry | null => {
  const same = found.filter(({ name }) => plain(name) === plain(dye.label))
  return same.length === 1 ? same[0] : null
}

/** The dyes mikro knows only the peaks of. One with several glows is left out: which curve is whose is not said. */
const withoutCurves = (kinds: readonly Dye[]): Bare[] =>
  kinds.flatMap((dye) => {
    const glows = dye.behaviours.filter(({ type, attribute }) => type === BehaviourType.Fluoresces && !attribute)
    const [glow] = glows
    if (glows.length !== 1 || !glow?.emission || glow.excitationCurve || glow.emissionCurve) return []
    const accession = dye.identifiers.find(({ source }) => source === KindSource.Fpbase)?.accession ?? null
    return [{ ...dye, accession, peaks: { excitation: glow.excitation ?? undefined, emission: glow.emission } }]
  })

const pointsOf = (curve: Curve) =>
  curve.length > 0 ? curve.map(([nm, value]) => ({ wavelength: `${nm} nm`, value })) : undefined

/** Fetch one's spectrum and keep it on the kind, with which entry it is: every channel is matched by it from then on. */
const useTake = () => {
  const [ensure] = useEnsureEntityKindMutation({ refetchQueries: ['KindCurves', 'ChannelLabelling'] })
  return async (dye: Bare, accession: string) => {
    const api = fpbase()
    if (!api) throw new Error('Getting a spectrum needs the desktop app.')
    const { excitation, emission } = await api.fetch(accession)
    await ensure({
      variables: {
        input: {
          key: dye.key,
          label: dye.label,
          category: dye.category,
          identifiers:
            dye.accession === accession ? undefined : [{ source: KindSource.Fpbase, accession }],
          behaviours: [
            {
              fluoresces: {
                ...dye.peaks,
                excitationCurve: pointsOf(excitation),
                emissionCurve: pointsOf(emission)
              }
            }
          ]
        }
      }
    })
  }
}

const peaks = ({ excitation, emission }: FpbaseEntry) =>
  excitation === null && emission === null ? null : `${excitation ?? '?'} → ${emission ?? '?'} nm`

/** Look a dye up in FPbase by a name, and take its spectrum. */
const Search = ({ dye }: { dye: Bare }) => {
  const take = useTake()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(dye.label)
  const [found, setFound] = useState<FpbaseEntry[] | null>(null)
  const [busy, setBusy] = useState(false)

  const during = async (work: () => Promise<void>, failed: string) => {
    setBusy(true)
    try {
      await work()
    } catch (error) {
      reportError(error, failed)
    } finally {
      setBusy(false)
    }
  }
  const search = () =>
    during(async () => setFound((await fpbase()?.search(name)) ?? []), "Couldn't ask FPbase")

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next && found === null) void search()
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-6 px-2 text-xs">
          {dye.label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="grid w-72 gap-2" align="start">
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void search()
          }}
        >
          <Input
            aria-label="Name in FPbase"
            className="h-7 text-xs"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={busy}>
            {busy ? <Loader2 className="size-3 animate-spin" /> : 'Search'}
          </Button>
        </form>
        {found?.length === 0 && !busy && (
          <p className="text-xs text-muted-foreground">
            FPbase has no spectrum under this name. Try a shorter one.
          </p>
        )}
        <ul className="grid max-h-56 gap-0.5 overflow-y-auto">
          {found?.map((entry) => (
            <li key={entry.accession}>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-full justify-between gap-2 px-2 text-xs"
                disabled={busy}
                onClick={() =>
                  during(async () => {
                    await take(dye, entry.accession)
                    setOpen(false)
                  }, `Couldn't get the spectrum of ${entry.name}`)
                }
              >
                <span className="truncate">{entry.name}</span>
                <span className="shrink-0 text-muted-foreground">{peaks(entry) ?? entry.kind}</span>
              </Button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Of these kinds (their ids), the dyes only the peaks are known of. Their whole spectra are fetched when
 * somebody asks: all that FPbase has under the very same name at once, any
 * other by looking for it.
 */
export const SpectraPrompt = ({ ids }: { ids: string[] }) => {
  const take = useTake()
  const [busy, setBusy] = useState(false)
  const { data } = useKindCurvesQuery({ variables: { ids }, skip: ids.length === 0 })
  const missing = withoutCurves(data?.entityKinds ?? [])
  if (missing.length === 0 || !fpbase()) return null

  const all = async () => {
    setBusy(true)
    try {
      for (const dye of missing) {
        const accession =
          dye.accession ?? surelyIs(dye, (await fpbase()?.search(dye.label)) ?? [])?.accession
        if (accession) await take(dye, accession)
      }
    } catch (error) {
      reportError(error, "Couldn't get the spectra from FPbase")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-1.5 rounded-md border border-dashed p-2 text-xs">
      <p className="text-muted-foreground">
        The full spectrum of {missing.length === 1 ? 'this dye is' : 'these dyes is'} not here yet.
        With it, channels are matched more exactly, for everyone.
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" className="h-6 px-2 text-xs" disabled={busy} onClick={all}>
          {busy ? <Loader2 className="size-3 animate-spin" /> : <Download className="size-3" />}
          Get from FPbase
        </Button>
        <span className="text-muted-foreground">or look for</span>
        {missing.map((dye) => (
          <Search key={dye.id} dye={dye} />
        ))}
      </div>
    </div>
  )
}
