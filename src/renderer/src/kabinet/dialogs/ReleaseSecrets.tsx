import { Arkitekt } from '@/core/connection/arkitekt/host'
import { profileLinkHost } from '@/core/tabs/sharing/use-active-scope'
import { Alert, AlertDescription } from '@/core/ui/alert'
import { Badge } from '@/core/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/core/ui/select'
import { openInBrowser } from '@/core/util/openInBrowser'
import {
  type ManifestInput,
  type MandateSettingsQuery,
  useMandateSettingsQuery
} from '@/lok/api/graphql'
import { KeyRound, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import type { ApprovableReleaseFragment } from '../api/graphql'
import { Section } from './parts'

type Slot = MandateSettingsQuery['mandateSettings'][number]
type Value = Slot['candidates'][number]

/**
 * What lok binds each of the release's settings to for you, and the values
 * you pick instead (`createMandate`'s `settingPicks`). `blocked` while a
 * required slot has neither lok's pick nor yours: the mandate would be refused.
 */
export const useReleaseSecrets = (release?: ApprovableReleaseFragment) => {
  const declared = release?.settings ?? []
  const [picks, setPicks] = useState<Record<string, string>>({})
  const query = useMandateSettingsQuery({
    variables: { manifest: (release?.mandateManifest ?? {}) as unknown as ManifestInput },
    skip: declared.length === 0,
    fetchPolicy: 'network-only'
  })
  const slots = query.data?.mandateSettings
  return {
    declared,
    slots,
    picks,
    pick: (key: string, value: string) => setPicks((prev) => ({ ...prev, [key]: value })),
    // Only real choices: a pick equal to lok's own adds nothing.
    settingPicks: (slots ?? []).flatMap((slot) =>
      picks[slot.key] && picks[slot.key] !== slot.picked?.id
        ? [{ key: slot.key, value: picks[slot.key] }]
        : []
    ),
    error: query.error,
    refetch: query.refetch,
    loading: declared.length > 0 && !slots && !query.error,
    blocked: (slots ?? []).some((slot) => slot.blocks && !picks[slot.key])
  }
}

const label = (value: Value) =>
  `${value.name}${value.last4 ? ` ••••${value.last4}` : ''}${value.organizationValue ? ' (organization)' : ''}`

/** Kontrol's App Settings page, opened on the slot's kind, when the deployment names its front door. */
const useManageValues = () => {
  const profile = Arkitekt.useActiveProfile()
  const host = profile ? profileLinkHost(profile) : null
  if (!host) return null
  return (kind?: string | null) =>
    openInBrowser(
      `${host.frontendUrl.replace(/\/+$/, '')}/organization/${encodeURIComponent(host.org)}/app-settings${kind ? `?kind=${encodeURIComponent(kind)}` : ''}`
    )
}

const SlotChoice = ({
  slot,
  chosen,
  onPick,
  manage
}: {
  slot: Slot
  chosen?: string
  onPick: (value: string) => void
  manage: ((kind?: string | null) => void) | null
}) => {
  const kind = slot.kind ? ` of kind "${slot.kind}"` : ''
  if (slot.candidates.length === 0) {
    return (
      <span className={slot.required ? 'text-xs text-destructive' : 'text-xs'}>
        {slot.required
          ? `No value${kind} you may use: installing is refused until one is added.`
          : 'None set: the app runs without it.'}{' '}
        {manage && (
          <button type="button" className="underline" onClick={() => manage(slot.kind)}>
            Add one in App Settings
          </button>
        )}
      </span>
    )
  }
  const value = chosen ?? slot.picked?.id
  return (
    <div className="flex flex-col gap-1">
      <Select value={value} onValueChange={onPick}>
        <SelectTrigger className="h-8 w-full text-xs">
          <SelectValue placeholder={`Several values${kind} fit: pick one`} />
        </SelectTrigger>
        <SelectContent>
          {slot.candidates.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id} className="text-xs">
              {label(candidate)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!value && slot.required && (
        <span className="text-xs text-destructive">
          Pick one: installing is refused until you do.
        </span>
      )}
    </div>
  )
}

/** The settings the app reads from lok, secrets first, with a warning when it reads any as you. */
export const ReleaseSecrets = ({ secrets }: { secrets: ReturnType<typeof useReleaseSecrets> }) => {
  const manage = useManageValues()
  if (secrets.declared.length === 0) return null
  const byKey = new Map((secrets.slots ?? []).map((slot) => [slot.key, slot]))
  const secretKeys = secrets.declared.filter((s) => s.secret).map((s) => s.key)

  return (
    <Section title="Reads from Lok">
      {secretKeys.length > 0 && (
        <Alert variant="destructive" className="mb-1">
          <TriangleAlert className="size-4" />
          <AlertDescription className="text-xs">
            This app reads {secretKeys.length === 1 ? 'a secret' : `${secretKeys.length} secrets`}{' '}
            as you (<span className="font-mono">{secretKeys.join(', ')}</span>). Every instance
            started under this approval can use {secretKeys.length === 1 ? 'it' : 'them'}: only
            authorize apps you trust with them.
          </AlertDescription>
        </Alert>
      )}
      <ul className="flex flex-col gap-2.5 text-sm">
        {[...secrets.declared]
          .sort((a, b) => Number(b.secret) - Number(a.secret))
          .map((setting) => {
            const slot = byKey.get(setting.key)
            return (
              <li key={setting.key} className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center gap-1.5">
                  <KeyRound className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="break-all font-mono text-xs">{setting.key}</span>
                  {setting.secret && (
                    <Badge variant="secondary" className="text-[10px]">
                      secret
                    </Badge>
                  )}
                  {setting.optional && (
                    <span className="text-xs text-muted-foreground">· optional</span>
                  )}
                </span>
                {setting.description && (
                  <span className="text-xs text-muted-foreground">{setting.description}</span>
                )}
                {slot && (
                  <SlotChoice
                    slot={slot}
                    chosen={secrets.picks[slot.key]}
                    onPick={(value) => secrets.pick(slot.key, value)}
                    manage={manage}
                  />
                )}
              </li>
            )
          })}
      </ul>
      {secrets.loading && <p className="text-xs text-muted-foreground">Checking what Lok binds…</p>}
      {secrets.error && (
        <p className="text-xs text-destructive">{`Couldn't ask Lok what it binds: ${secrets.error.message}`}</p>
      )}
      {manage && !secrets.loading && (
        <button
          type="button"
          className="self-start text-xs text-muted-foreground underline"
          onClick={() => void secrets.refetch()}
        >
          Added a value? Check again
        </button>
      )}
    </Section>
  )
}
