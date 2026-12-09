import { AutoDerivedStringField, StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { X } from 'lucide-react'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import type { KindIdentifierInput } from '../../api/graphql'
import { kindKeyOf } from './mentionTargets'
import { SOURCE_ICON } from './reagentIcons'
import { citeIdentifier } from './reagentTypes'

/** What the kind dialogs share: the name with its tucked-away key, and the database entries a kind is listed under. */

export const blank = (value: string | null | undefined) => (value ? value : undefined)
export const listOf = (...ids: (string | null | undefined)[]) => ids.filter((id): id is string => !!id)

/** The database entries a kind is listed under, each removable; nothing when it has none. */
export const LinkedEntries = ({
  entries,
  onRemove
}: {
  entries: readonly KindIdentifierInput[]
  onRemove: (entry: KindIdentifierInput) => void
}) =>
  entries.length === 0 ? null : (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((entry) => {
        const Icon = SOURCE_ICON[entry.source]
        return (
          <span
            key={`${entry.source}:${entry.accession}`}
            className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 py-0.5 pl-2 pr-1 font-mono text-xs"
          >
            <Icon className="size-3" />
            {citeIdentifier(entry)}
            <button
              type="button"
              aria-label={`Remove ${citeIdentifier(entry)}`}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-background/60 hover:text-foreground"
              onClick={() => onRemove(entry)}
            >
              <X className="size-3" />
            </button>
          </span>
        )
      })}
    </div>
  )

/**
 * A new kind's name, and the key apps ask for it by. The key follows the name
 * and stays out of the way as one line under it; "Change" opens the field.
 * Expects `label` and `key` in the form around it.
 */
export const NameFields = ({ placeholder }: { placeholder?: string }) => {
  const key = useWatch({ name: 'key' }) as string
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="grid gap-1">
        <StringField name="label" label="Name" placeholder={placeholder} />
        {key && !open && (
          <p className="text-xs text-muted-foreground">
            Apps ask for it as <span className="font-mono text-foreground">{key}</span>.{' '}
            <button
              type="button"
              className="underline decoration-dotted underline-offset-2 hover:text-foreground"
              onClick={() => setOpen(true)}
            >
              Change
            </button>
          </p>
        )}
      </div>
      {/* Mounted even while tucked away: it is what derives the key from the name. */}
      <div className={open ? undefined : 'hidden'}>
        <AutoDerivedStringField
          name="key"
          sourceName="label"
          deriveValue={kindKeyOf}
          label="Key"
          description="One word, what apps ask for. It cannot be changed later."
        />
      </div>
    </>
  )
}
