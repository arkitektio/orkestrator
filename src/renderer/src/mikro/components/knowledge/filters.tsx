import { DateTimeRangePicker } from '@/core/ui/date-time-range-picker'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/core/ui/dropdown-menu'
import { FilterClear, FilterSearchField, FilterTrigger } from '@/core/ui/filter-bar'
import {
  parseAsIsoDateTime,
  parseAsString,
  parseAsStringLiteral,
  useQueryState
} from '@/core/util/hooks/use-search-param-state'
import { useDebounce } from '@uidotdev/usehooks'
import { ArrowDownWideNarrow, ArrowUpDown, ArrowUpWideNarrow } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { Ordering, useHomeFilterOptionsQuery } from '../../api/graphql'
import { PeopleFilter } from '../home/HomeFilters'

/** A page's own filters, for the row's "anything narrowing?" and Clear. */
export type ExtraFilters = { active: boolean; clear: () => void }

/**
 * The filter row every knowledge list shares with mikro's lists: search, who made it,
 * when, the order, and Clear; a page puts its own pills between. State lives in the URL
 * (only what was changed), so a narrowed list is a link. `dates` says which time the
 * range filters: when it was made, or (an event) when it happened; `false` leaves the
 * people and date pills out, for a type whose filter has neither.
 */
export const useKnowledgeFilters = <S extends string>({
  placeholder,
  sorts,
  defaultSort,
  dates = 'created',
  search: searchable = true,
  extra
}: {
  placeholder: string
  sorts: Record<S, string>
  defaultSort: NoInfer<S>
  dates?: 'created' | 'start' | false
  search?: boolean
  extra?: ExtraFilters
}) => {
  const keys = Object.keys(sorts) as [S, ...S[]]
  const [search, setSearch] = useQueryState('search', parseAsString.withDefault(''))
  const [owner, setOwner] = useQueryState('user', parseAsString)
  const [from, setFrom] = useQueryState('after', parseAsIsoDateTime)
  const [to, setTo] = useQueryState('before', parseAsIsoDateTime)
  const [sort, setSort] = useQueryState('sort', parseAsStringLiteral(keys).withDefault(defaultSort))
  const [dir, setDir] = useQueryState(
    'dir',
    parseAsStringLiteral(['ASC', 'DESC'] as const).withDefault('DESC')
  )
  // The range picker keeps its own range; remount it when Clear resets it.
  const [pickerKey, setPickerKey] = useState(0)

  const { data: options } = useHomeFilterOptionsQuery({ fetchPolicy: 'cache-first' })
  const members = useMemo(
    () => [...new Set((options?.members ?? []).map((member) => member.user.sub))],
    [options?.members]
  )

  const settled = useDebounce(search.trim(), 400)
  const fromKey = from?.getTime()
  const toKey = to?.getTime()
  const base = useMemo(
    () => ({
      ...(settled ? { search: settled } : {}),
      ...(owner && dates ? { owner } : {}),
      ...(from && dates
        ? dates === 'start'
          ? { after: from.toISOString() }
          : { createdAfter: from.toISOString() }
        : {}),
      ...(to && dates
        ? dates === 'start'
          ? { before: to.toISOString() }
          : { createdBefore: to.toISOString() }
        : {})
    }),
    // The dates are compared by time: the URL parser hands out a fresh Date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settled, owner, fromKey, toKey, dates]
  )
  const direction = dir === 'ASC' ? Ordering.Asc : Ordering.Desc
  const ordering = useMemo(
    () => [{ [sort]: direction } as Partial<Record<S, Ordering>>],
    [sort, direction]
  )

  const customOrder = sort !== defaultSort || dir !== 'DESC'
  const filtered = !!search || !!owner || !!from || !!to || customOrder || !!extra?.active
  const clear = () => {
    setSearch(null)
    setOwner(null)
    setFrom(null)
    setTo(null)
    setSort(null)
    setDir(null)
    setPickerKey((key) => key + 1)
    extra?.clear()
  }

  const bar = (pills?: ReactNode) => (
    <div className="flex flex-wrap items-center gap-2">
      {searchable && (
        <FilterSearchField
          value={search}
          onChange={(value) => setSearch(value || null)}
          placeholder={placeholder}
        />
      )}
      {pills}
      {dates && (
        <>
          <PeopleFilter value={owner} onChange={setOwner} members={members} />
          <DateTimeRangePicker
            key={pickerKey}
            align="start"
            initialDateFrom={from || undefined}
            initialDateTo={to || undefined}
            onUpdate={({ range }) => {
              setFrom(range.from || null)
              setTo(range.to || null)
            }}
          />
        </>
      )}
      {keys.length > 1 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <FilterTrigger active={customOrder} icon={ArrowUpDown} aria-label="Sort">
              {sorts[sort]}
              {dir === 'ASC' ? (
                <ArrowUpWideNarrow className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownWideNarrow className="h-3.5 w-3.5" />
              )}
            </FilterTrigger>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={sort}
              onValueChange={(value) => setSort(value === defaultSort ? null : (value as S))}
            >
              {keys.map((key) => (
                <DropdownMenuRadioItem key={key} value={key}>
                  {sorts[key]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Direction</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={dir}
              onValueChange={(value) => setDir(value === 'DESC' ? null : (value as 'ASC'))}
            >
              <DropdownMenuRadioItem value="DESC">Descending</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="ASC">Ascending</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {filtered && <FilterClear onClear={clear} />}
    </div>
  )

  return { base, ordering, bar }
}

/** A pick-one filter held in the URL under `key`. */
export const useUrlPick = (key: string) => {
  const [value, setValue] = useQueryState(key, parseAsString)
  return {
    value,
    set: (next: string | null) => void setValue(next),
    active: value !== null,
    clear: () => void setValue(null)
  }
}
