import { useSelf } from '@/core/connection/useSelf'
import { useDialogSubmit } from '@/core/dialogs/useDialogSubmit'
import { ChoicesField } from '@/core/forms/ChoicesField'
import { GraphQLListSearchField } from '@/core/forms/GraphQLListSearchField'
import { GraphQLSearchField } from '@/core/forms/GraphQLSearchField'
import { StructureDisplay } from '@/core/smart/display/StructureDisplay'
import { Button } from '@/core/ui/button'
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/core/ui/dialog'
import { Form } from '@/core/ui/form'
import { cn } from '@/core/util/utils'
import { DateTimeField } from '@arkitektio/bsx/ports/forms/DateTimeField'
import { StringField } from '@arkitektio/bsx/ports/forms/StringField'
import { Check, EyeOff, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm, useFormContext, useWatch } from 'react-hook-form'
import {
  BlindHide,
  type DesignProjectInput,
  type EventRuleFragment,
  type EventRuleInput,
  KindCategory,
  ParameterType,
  type ProjectDesignFragment,
  useDeclaredAttributesQuery,
  useDesignProjectMutation,
  useEntityKindOptionsLazyQuery,
  useEntityOptionsLazyQuery,
  useGetProjectDesignQuery,
  useGetProtocolQuery,
  useHomeFilterOptionsQuery,
  usePreviewProjectDesignLazyQuery,
  useProtocolOptionsLazyQuery
} from '../../api/graphql'
import { CATEGORY_LABEL } from '../../components/entity/categories'

type RuleRow = {
  protocol: string
  role: string
  parameter: string
  equals: string
  attribute: string
  holds: string
  withKind: string
  withEntity: string
  after?: Date | string
  before?: Date | string
}
type SlotRow = {
  key: string
  label: string
  kinds: string
  category: KindCategory | 'ANY'
  min: string
  max: string
  auto: boolean
  include: RuleRow
}
type GroupRow = { key: string; label: string; slot: string; rule: RuleRow }
type BlindRow = { protocol: string; hide: BlindHide; roles: string }
/** One attribute kept from blind members, as `Kind.attribute`. */
type BlindAttributeRow = { attribute: string }
type Values = {
  name: string
  description: string
  slots: SlotRow[]
  groups: GroupRow[]
  blind: string[]
  blindTo: BlindRow[]
  blindAttributes: BlindAttributeRow[]
  codeNames: boolean
  /** Whether the blinded protocols were filled in from the groups once (or came saved). */
  blindSeeded: boolean
  /** As `blindSeeded`, for the attributes (filled once the kinds have loaded). */
  attributesSeeded: boolean
  entities: string[]
}

const HIDES = [
  { label: 'what was used (values, reagents)', value: BlindHide.Used },
  { label: 'the whole event', value: BlindHide.All }
]

const STEPS = ['Basics', 'Layout', 'Groups', 'Blinding', 'Members'] as const

const CATEGORIES = [
  { label: 'only the kinds listed', value: 'ANY' },
  ...Object.values(KindCategory)
    .filter((category) => category !== KindCategory.Region)
    .map((category) => ({
      label: `or any ${CATEGORY_LABEL[category].toLowerCase()}`,
      value: category
    }))
]

const blankRule = (): RuleRow => ({
  protocol: '',
  role: '',
  parameter: '',
  equals: '',
  attribute: '',
  holds: '',
  withKind: '',
  withEntity: ''
})

const ruleRow = (rule?: EventRuleFragment | null): RuleRow =>
  rule
    ? {
        protocol: rule.protocol ?? '',
        role: rule.role ?? '',
        parameter: rule.where[0]?.parameter ?? '',
        equals: rule.where[0] ? String(rule.where[0].equals) : '',
        attribute: rule.has[0]?.attribute ?? '',
        holds: rule.has[0] ? String(rule.has[0].equals) : '',
        withKind: rule.withKind ?? '',
        withEntity: rule.withEntity ?? '',
        after: rule.after ? new Date(rule.after) : undefined,
        before: rule.before ? new Date(rule.before) : undefined
      }
    : blankRule()

const valuesOf = (
  project?: ProjectDesignFragment & { name: string; description?: string | null }
): Values => ({
  name: project?.name ?? '',
  description: project?.description ?? '',
  slots: (project?.layout ?? []).map((slot) => ({
    key: slot.key,
    label: slot.label ?? '',
    kinds: slot.kinds.join(', '),
    category: slot.categories[0] ?? 'ANY',
    min: String(slot.min),
    max: slot.max == null ? '' : String(slot.max),
    auto: !!slot.include,
    include: ruleRow(slot.include)
  })),
  groups: (project?.groups ?? []).map((group) => ({
    key: group.key,
    label: group.label ?? '',
    slot: group.slot ?? '',
    rule: ruleRow(group.rule)
  })),
  blind: [],
  blindTo: (project?.blindTo ?? []).map((b) => ({
    protocol: b.protocol.id,
    hide: b.hide,
    roles: b.roles.join(', ')
  })),
  blindAttributes: (project?.blindAttributes ?? []).flatMap((b) =>
    b.attributes.map((key) => ({ attribute: `${b.kind.key}.${key}` }))
  ),
  codeNames: project?.codeNames ?? true,
  blindSeeded: !!project,
  attributesSeeded: !!project,
  entities: []
})

/** A rule names a protocol, an attribute, or both. */
const ruled = (row: RuleRow) => !!(row.protocol || row.attribute)

// The server types `equals` as the protocol (or kind) declares it.
const ruleOf = (row: RuleRow): EventRuleInput => ({
  protocol: row.protocol || undefined,
  role: row.role || undefined,
  where: row.parameter ? [{ parameter: row.parameter, equals: row.equals }] : undefined,
  has: row.attribute ? [{ attribute: row.attribute, equals: row.holds }] : undefined,
  withKind: row.withKind || undefined,
  withEntity: row.withEntity || undefined,
  after: row.after ? new Date(row.after).toISOString() : undefined,
  before: row.before ? new Date(row.before).toISOString() : undefined
})

const slug = (text: string, fallback: string) =>
  text
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^[^A-Za-z]+/, '')
    .replace(/_+$/, '') || fallback

/** The input the server takes. */
const inputOf = (values: Values, project: string | undefined): DesignProjectInput => ({
  id: project,
  name: values.name || (project ? undefined : 'Untitled project'),
  description: values.description || undefined,
  layout: values.slots.map((slot, index) => ({
    key: slug(slot.key || slot.label, `slot${index + 1}`),
    label: slot.label || undefined,
    kinds: slot.kinds
      .split(',')
      .map((kind) => kind.trim())
      .filter(Boolean),
    categories: slot.category === 'ANY' ? [] : [slot.category],
    min: Number(slot.min || 0),
    max: slot.max === '' ? undefined : Number(slot.max),
    include: slot.auto && ruled(slot.include) ? ruleOf(slot.include) : undefined
  })),
  groups: values.groups
    .filter((group) => ruled(group.rule))
    .map((group, index) => ({
      key: slug(group.key || group.label, `group${index + 1}`),
      label: group.label || undefined,
      slot: group.slot || undefined,
      rule: ruleOf(group.rule)
    })),
  blindTo: (values.blindTo ?? [])
    .filter((b) => b.protocol)
    .map((b) => ({
      protocol: b.protocol,
      hide: b.hide,
      roles: b.roles
        .split(',')
        .map((role) => role.trim())
        .filter(Boolean)
    })),
  blindAttributes: Object.entries(
    (values.blindAttributes ?? []).reduce<Record<string, string[]>>((byKind, row) => {
      const [kind, key] = row.attribute.split('.')
      if (kind && key) byKind[kind] = [...(byKind[kind] ?? []), key]
      return byKind
    }, {})
  ).map(([kind, attributes]) => ({ kind, attributes })),
  codeNames: values.codeNames,
  entities: values.entities.length ? values.entities : undefined
})

/** Every attribute a kind declares, once per key: what a rule can ask its entities to hold. */
const useAttributeOptions = () => {
  const { data } = useDeclaredAttributesQuery({ fetchPolicy: 'cache-first' })
  return useMemo(() => {
    const kinds = data?.entityKinds ?? []
    const byKey = new Map(kinds.flatMap((k) => k.attributes.map((a) => [a.key, a] as const)))
    const perKind = kinds.flatMap((k) =>
      k.attributes.map((a) => ({ label: `${k.key} · ${a.key}`, value: `${k.key}.${a.key}` }))
    )
    return { byKey, perKind }
  }, [data])
}

/** Whom: who took part in a protocol (a role, a value, a partner, a window), and who holds an attribute. */
const RuleFields = ({ name }: { name: string }) => {
  const form = useFormContext()
  const protocol = useWatch({ control: form.control, name: `${name}.protocol` }) as string
  const role = useWatch({ control: form.control, name: `${name}.role` }) as string
  const attribute = useWatch({ control: form.control, name: `${name}.attribute` }) as string
  const { data } = useGetProtocolQuery({ variables: { id: protocol }, skip: !protocol })
  const [searchProtocols] = useProtocolOptionsLazyQuery()
  const [searchKinds] = useEntityKindOptionsLazyQuery()
  const [searchEntities] = useEntityOptionsLazyQuery()
  const attributes = useAttributeOptions()
  const spec = data?.protocol
  const parameters = [
    ...(spec?.parameters ?? []),
    ...(spec?.roles ?? []).filter((r) => !role || r.key === role).flatMap((r) => r.parameters)
  ]
  const held = attributes.byKey.get(attribute)
  return (
    <div className="grid grid-cols-2 gap-2 rounded-md border border-border/60 p-2">
      <ChoicesField
        name={`${name}.attribute`}
        label="Holds"
        options={[
          { label: 'no attribute needed', value: '' },
          ...[...attributes.byKey.keys()].map((key) => ({ label: key, value: key }))
        ]}
      />
      {held?.type === ParameterType.Choice ? (
        <ChoicesField
          name={`${name}.holds`}
          label="Equals"
          options={(held.choices ?? []).map((c) => ({ label: c, value: c }))}
        />
      ) : (
        <StringField name={`${name}.holds`} label="Equals" placeholder="KO" />
      )}
      <GraphQLSearchField
        name={`${name}.protocol`}
        label="Took part in (optional with an attribute)"
        searchQuery={searchProtocols}
      />
      <ChoicesField
        name={`${name}.role`}
        label="As"
        options={[
          { label: 'any role', value: '' },
          ...(spec?.roles ?? []).map((role) => ({
            label: role.implicit ? 'reagent used' : role.key,
            value: role.key
          }))
        ]}
      />
      {parameters.length > 0 && (
        <>
          <ChoicesField
            name={`${name}.parameter`}
            label="Where"
            options={[
              { label: 'no value needed', value: '' },
              ...parameters.map((p) => ({
                label: p.unit ? `${p.key} (${p.unit})` : p.key,
                value: p.key
              }))
            ]}
          />
          <StringField name={`${name}.equals`} label="Equals" placeholder="2" />
        </>
      )}
      <GraphQLSearchField
        name={`${name}.withKind`}
        label="With a reagent of kind"
        searchQuery={searchKinds}
      />
      <GraphQLSearchField
        name={`${name}.withEntity`}
        label="Or with exactly"
        searchQuery={searchEntities}
      />
      <DateTimeField name={`${name}.after`} label="After" />
      <DateTimeField name={`${name}.before`} label="Before" />
    </div>
  )
}

const LayoutStep = () => {
  const form = useFormContext<Values>()
  const slots = useFieldArray({ control: form.control, name: 'slots' })
  const autos = useWatch({ control: form.control, name: 'slots' })
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        What may be in it. An entity goes in the one slot that takes its kind; a full slot refuses
        more. A slot can also bring in, by rule, whatever took part in an event. Without slots,
        anything goes.
      </p>
      {slots.fields.map((field, index) => (
        <div key={field.id} className="grid gap-2 rounded-lg border border-border/60 p-3">
          <div className="grid grid-cols-[1fr_1fr_12rem_4rem_4rem_auto] items-end gap-2">
            <StringField name={`slots.${index}.label`} label="Slot" placeholder="Animals" />
            <StringField name={`slots.${index}.kinds`} label="Kinds" placeholder="Mouse, Rat" />
            <ChoicesField name={`slots.${index}.category`} label="Takes" options={CATEGORIES} />
            <StringField name={`slots.${index}.min`} label="Min" />
            <StringField name={`slots.${index}.max`} label="Max" placeholder="any" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => slots.remove(index)}
              aria-label="Remove"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...form.register(`slots.${index}.auto`)} />
            Bring in whatever took part in an event
          </label>
          {autos?.[index]?.auto && <RuleFields name={`slots.${index}.include`} />}
        </div>
      ))}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            slots.append({
              key: '',
              label: '',
              kinds: '',
              category: 'ANY',
              min: '0',
              max: '',
              auto: false,
              include: blankRule()
            })
          }
        >
          <Plus className="mr-1 h-3 w-3" /> Slot
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            slots.append({
              key: 'reagents',
              label: 'Reagents',
              kinds: '',
              category: KindCategory.Reagent,
              min: '0',
              max: '',
              auto: false,
              include: blankRule()
            })
          }
        >
          <Plus className="mr-1 h-3 w-3" /> Reagents
        </Button>
      </div>
    </div>
  )
}

const GroupsStep = () => {
  const form = useFormContext<Values>()
  const groups = useFieldArray({ control: form.control, name: 'groups' })
  const slots = useWatch({ control: form.control, name: 'slots' }) ?? []
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Each group takes the members a recorded event sorts into it, worked out whenever it is read:
        record or correct an event and the groups follow. A member in no group, or in two, is
        flagged.
      </p>
      {groups.fields.map((field, index) => (
        <div key={field.id} className="grid gap-2 rounded-lg border border-border/60 p-3">
          <div className="grid grid-cols-[1fr_12rem_auto] items-end gap-2">
            <StringField name={`groups.${index}.label`} label="Group" placeholder="AAV-GFP" />
            <ChoicesField
              name={`groups.${index}.slot`}
              label="Sorts"
              options={[
                { label: 'the first slot', value: '' },
                ...slots.map((slot, i) => ({
                  label: slot.label || slot.key || `slot ${i + 1}`,
                  value: slug(slot.key || slot.label, `slot${i + 1}`)
                }))
              ]}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => groups.remove(index)}
              aria-label="Remove"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <RuleFields name={`groups.${index}.rule`} />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() => groups.append({ key: '', label: '', slot: '', rule: blankRule() })}
      >
        <Plus className="mr-1 h-3 w-3" /> Group
      </Button>
    </div>
  )
}

const BlindingStep = ({ already }: { already: readonly string[] }) => {
  const form = useFormContext<Values>()
  const blind = useWatch({ control: form.control, name: 'blind' }) ?? []
  const { data } = useHomeFilterOptionsQuery({ fetchPolicy: 'cache-first' })
  const { userId } = useSelf()
  // The owner always sees everything, so is never offered.
  const members = useMemo(
    () =>
      [...new Set((data?.members ?? []).map((member) => member.user.sub))].filter(
        (sub) => sub !== userId
      ),
    [data?.members, userId]
  )
  const toggle = (sub: string) =>
    form.setValue('blind', blind.includes(sub) ? blind.filter((s) => s !== sub) : [...blind, sub])
  const hidden = useFieldArray({ control: form.control, name: 'blindTo' })
  const hiddenAttributes = useFieldArray({ control: form.control, name: 'blindAttributes' })
  const attributes = useAttributeOptions()
  const [searchProtocols] = useProtocolOptionsLazyQuery()
  // A new design starts blind to the protocols its groups are decided by.
  useEffect(() => {
    if (form.getValues('blindSeeded')) return
    form.setValue('blindSeeded', true)
    const protocols = [
      ...new Set(
        form
          .getValues('groups')
          .map((g) => g.rule.protocol)
          .filter(Boolean)
      )
    ]
    if (form.getValues('blindTo').length === 0) {
      protocols.forEach((protocol) => hidden.append({ protocol, hide: BlindHide.Used, roles: '' }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // ...and to the attributes they sort by, on every kind declaring one.
  useEffect(() => {
    if (form.getValues('attributesSeeded') || !attributes.perKind.length) return
    form.setValue('attributesSeeded', true)
    const keys = new Set(form.getValues('groups').map((g) => g.rule.attribute).filter(Boolean))
    if (form.getValues('blindAttributes').length === 0) {
      attributes.perKind
        .filter((option) => keys.has(option.value.split('.')[1]))
        .forEach((option) => hiddenAttributes.append({ attribute: option.value }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attributes.perKind])
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        A blind member does not see its groups, nor what the protocols below used, until you lift
        it. You, the owner, always see everything.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register('codeNames')} />
        Show members by code (S-07), not by name
      </label>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Kept from blind members</legend>
        {hidden.fields.map((field, index) => (
          <div key={field.id} className="grid grid-cols-[1fr_14rem_10rem_auto] items-end gap-2">
            <GraphQLSearchField
              name={`blindTo.${index}.protocol`}
              label="Protocol"
              searchQuery={searchProtocols}
            />
            <ChoicesField name={`blindTo.${index}.hide`} label="Hide" options={HIDES} />
            <StringField name={`blindTo.${index}.roles`} label="Also roles" placeholder="virus" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => hidden.remove(index)}
              aria-label="Remove"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => hidden.append({ protocol: '', hide: BlindHide.Used, roles: '' })}
        >
          <Plus className="mr-1 h-3 w-3" /> Protocol
        </Button>
        {hiddenAttributes.fields.map((field, index) => (
          <div key={field.id} className="grid grid-cols-[1fr_auto] items-end gap-2">
            <ChoicesField
              name={`blindAttributes.${index}.attribute`}
              label="Attribute"
              options={attributes.perKind}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => hiddenAttributes.remove(index)}
              aria-label="Remove"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => hiddenAttributes.append({ attribute: '' })}
        >
          <Plus className="mr-1 h-3 w-3" /> Attribute
        </Button>
      </fieldset>
      <span className="text-sm font-medium">Blind members</span>
      <div className="grid gap-1">
        {members.map((sub) => {
          const on = blind.includes(sub) || already.includes(sub)
          return (
            <button
              key={sub}
              type="button"
              disabled={already.includes(sub)}
              onClick={() => toggle(sub)}
              className={cn(
                'flex items-center gap-2 rounded-md border border-border/60 px-2 py-1.5 text-left text-sm hover:bg-muted/40',
                on && 'border-primary/50 bg-primary/5'
              )}
            >
              <StructureDisplay identifier="@lok/user" id={sub} variant="chip" fallback={sub} />
              <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                {already.includes(sub) ? (
                  <>
                    <EyeOff className="h-3 w-3" /> blind already
                  </>
                ) : on ? (
                  <>
                    <Check className="h-3 w-3" /> blind
                  </>
                ) : (
                  'sees all'
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

const MembersStep = () => {
  const [searchEntities] = useEntityOptionsLazyQuery()
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Add members by hand; each must fit a slot with room. Their parts come along.
      </p>
      <GraphQLListSearchField name="entities" label="Entities" searchQuery={searchEntities} />
    </div>
  )
}

/** What the design would do, as the server works it out: slot fill, group sizes, or why it is refused. */
const Preview = ({ input }: { input: DesignProjectInput }) => {
  const [run, { data }] = usePreviewProjectDesignLazyQuery({ fetchPolicy: 'network-only' })
  const key = JSON.stringify(input ?? null)
  useEffect(() => {
    const timer = setTimeout(() => run({ variables: { input } }), 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, run])
  const preview = data?.previewProjectDesign
  if (!preview) return null
  if (preview.error) {
    return (
      <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
        {preview.error}
      </p>
    )
  }
  return (
    <div className="flex flex-wrap gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
      {preview.slots.map((slot) => (
        <span key={slot.key} className="rounded-full border border-border px-2 py-0.5">
          {slot.label ?? slot.key}: {slot.count}
          {slot.max != null ? ` / ${slot.min}–${slot.max}` : slot.min ? ` / ≥${slot.min}` : ''}
          {slot.included ? ` (${slot.included} by rule)` : ''}
        </span>
      ))}
      {preview.groups.map((group) => (
        <span key={group.key} className="rounded-full border border-primary/40 px-2 py-0.5">
          {group.label ?? group.key}: {group.count}
        </span>
      ))}
      {preview.unassigned > 0 && (
        <span className="text-amber-600">{preview.unassigned} in no group</span>
      )}
      {preview.conflicts > 0 && (
        <span className="text-destructive">{preview.conflicts} in several</span>
      )}
    </div>
  )
}

/** Make a project, or (`project`) change its design: basics, layout, groups, who is blind, members. */
export const ProjectWizardForm = ({
  project,
  entities
}: {
  project?: string
  entities?: string[]
}) => {
  const { data } = useGetProjectDesignQuery({ variables: { id: project ?? '' }, skip: !project })
  const form = useForm<Values>({ defaultValues: { ...valuesOf(), entities: entities ?? [] } })
  useEffect(() => {
    if (data?.project) form.reset(valuesOf(data.project))
  }, [data, form])
  const [step, setStep] = useState(0)
  const values = useWatch({ control: form.control }) as Values

  const input = useMemo(() => inputOf(values, project), [values, project])

  const [design] = useDesignProjectMutation({
    refetchQueries: ['GetProjects', 'GetProject', 'GetProjectDesign', 'GetEntity']
  })
  const { submit, submitting } = useDialogSubmit(
    async (raw: Values) => {
      if (!raw.name.trim()) throw new Error('Give it a name')
      const built = inputOf(raw, project)
      return design({
        variables: { input: { ...built, blind: raw.blind.length ? raw.blind : undefined } }
      })
    },
    { errorTitle: project ? "Couldn't save the design" : "Couldn't make the project" }
  )
  const already = (data?.project.blindings ?? []).filter((b) => !b.unblindedAt).map((b) => b.sub)
  const last = step === STEPS.length - 1

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{project ? 'Project design' : 'New project'}</DialogTitle>
          <DialogDescription>
            {project
              ? 'What may be in it, how its members are grouped, who is kept blind.'
              : 'One piece of work, such as a study: what may be in it, how it is grouped, who is kept blind.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-1 px-6 pb-2">
          {STEPS.map((label, index) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(index)}
              className={cn(
                'flex-1 border-b-2 pb-1 text-xs font-medium',
                index === step
                  ? 'border-primary text-foreground'
                  : 'border-border text-muted-foreground'
              )}
            >
              {index + 1}. {label}
            </button>
          ))}
        </div>
        <DialogBody className="grid gap-4">
          {step === 0 && (
            <>
              <StringField name="name" label="Name" placeholder="AIS development" />
              <StringField name="description" label="Description" />
            </>
          )}
          {step === 1 && <LayoutStep />}
          {step === 2 && <GroupsStep />}
          {step === 3 && <BlindingStep already={already} />}
          {step === 4 && <MembersStep />}
          <Preview input={input} />
        </DialogBody>
        <DialogFooter>
          {step > 0 && (
            <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {!last && (
            <Button type="button" variant="outline" onClick={() => setStep(step + 1)}>
              Next
            </Button>
          )}
          <Button type="submit" disabled={submitting}>
            {project ? 'Save' : 'Create'}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
