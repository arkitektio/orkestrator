import { useDialog } from '@/core/dialogs/registry'
import { MikroEntityKind } from '@/core/linkers'
import { PageAction } from '@/core/ui/page-action'
import { PlusIcon } from 'lucide-react'
import { useMemo } from 'react'
import { type EntityKindFilter, type EntityKindOrder, KindCategory } from '../api/graphql'
import { useKnowledgeFilters, useUrlPick } from '../components/knowledge/filters'
import { CategoryPicker, categoryOf } from '../components/knowledge/pickers'
import { EntityKindList } from '../components/lists/KnowledgeLists'
import { MIKRO_HELP } from '../help'

const NOT_REAGENTS = Object.values(KindCategory).filter((category) => category !== KindCategory.Reagent)

/** Kinds of things (reagents apart, on their own list), and the regions measurements name: one category pill tells them apart. */
const Page = () => {
  const { openDialog } = useDialog()
  const category = useUrlPick('category')
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: 'Search kinds…',
    sorts: { createdAt: 'Date created', label: 'Label', key: 'Key' },
    defaultSort: 'createdAt',
    extra: category
  })
  const chosen = categoryOf(category.value)
  const picked = chosen === KindCategory.Reagent ? undefined : chosen
  const filters: EntityKindFilter = useMemo(
    // Reagents have a list of their own.
    () => ({ ...base, category: picked ? [picked] : NOT_REAGENTS }),
    [base, picked]
  )
  return (
    <MikroEntityKind.ListPage
      title="Entity Kinds"
      help={MIKRO_HELP.entityKinds}
      pageActions={
        <>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() => openDialog('createentitykind', { category: picked }, { size: 'medium' })}
          >
            New Kind
          </PageAction>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {bar(<CategoryPicker pick={category} regions reagents={false} />)}
        <EntityKindList filters={filters} ordering={ordering as EntityKindOrder[]} />
      </div>
    </MikroEntityKind.ListPage>
  )
}

export default Page
