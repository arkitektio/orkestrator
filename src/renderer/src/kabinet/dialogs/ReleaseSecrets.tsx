import { Alert, AlertDescription } from '@/core/ui/alert'
import { Badge } from '@/core/ui/badge'
import {
  type ManifestInput,
  type MandateSettingsQuery,
  useMandateSettingsQuery
} from '@/lok/api/graphql'
import { KeyRound, TriangleAlert } from 'lucide-react'
import type { ApprovableReleaseFragment } from '../api/graphql'
import { Section } from './parts'

type Slot = MandateSettingsQuery['mandateSettings'][number]

/**
 * What lok binds each of the release's settings to for you: the same pick
 * `createMandate` makes, and refuses on. `blocked` is true while a required
 * one has no value (or several), so the mandate would be refused.
 */
export const useReleaseSecrets = (release?: ApprovableReleaseFragment) => {
  const declared = release?.settings ?? []
  const query = useMandateSettingsQuery({
    variables: { manifest: (release?.mandateManifest ?? {}) as unknown as ManifestInput },
    skip: declared.length === 0,
    fetchPolicy: 'network-only'
  })
  const slots = query.data?.mandateSettings
  return {
    declared,
    slots,
    error: query.error,
    loading: declared.length > 0 && !slots && !query.error,
    blocked: (slots ?? []).some((slot) => slot.blocks)
  }
}

const status = (slot: Slot) => {
  if (slot.picked) {
    const owner = slot.picked.organizationValue ? "your organization's" : 'your own'
    const tail = slot.picked.last4 ? ` (…${slot.picked.last4})` : ''
    return { text: `Reads ${owner} "${slot.picked.name}"${tail}.`, bad: false }
  }
  const kind = slot.kind ? ` of kind "${slot.kind}"` : ''
  if (slot.ambiguous) {
    return {
      text: `${slot.candidates} of your values${kind} fit, so none is picked${slot.required ? ': installing is refused until only one does' : ''}.`,
      bad: slot.required
    }
  }
  return slot.required
    ? {
        text: `No value${kind} you may use: installing is refused until one is added in Lok.`,
        bad: true
      }
    : { text: 'None set: the app runs without it.', bad: false }
}

/** The settings the app reads from lok, secrets first, with a warning when it reads any as you. */
export const ReleaseSecrets = ({ secrets }: { secrets: ReturnType<typeof useReleaseSecrets> }) => {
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
      <ul className="flex flex-col gap-1.5 text-sm">
        {[...secrets.declared]
          .sort((a, b) => Number(b.secret) - Number(a.secret))
          .map((setting) => {
            const slot = byKey.get(setting.key)
            const line = slot ? status(slot) : undefined
            return (
              <li key={setting.key} className="flex min-w-0 flex-col">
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
                {line && (
                  <span className={line.bad ? 'text-xs text-destructive' : 'text-xs'}>
                    {line.text}
                  </span>
                )}
              </li>
            )
          })}
      </ul>
      {secrets.loading && <p className="text-xs text-muted-foreground">Checking what Lok binds…</p>}
      {secrets.error && (
        <p className="text-xs text-destructive">{`Couldn't ask Lok what it binds: ${secrets.error.message}`}</p>
      )}
    </Section>
  )
}
