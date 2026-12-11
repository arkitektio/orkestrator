import { AutoDerivedStringField, StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { kindKeyOf } from './mentionTargets'

/** What the kind dialogs share: the name with its tucked-away key. */

export const blank = (value: string | null | undefined) => (value ? value : undefined)
export const listOf = (...ids: (string | null | undefined)[]) => ids.filter((id): id is string => !!id)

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
