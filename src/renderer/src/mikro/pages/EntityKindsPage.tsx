import { useDialog } from '@/core/dialogs/registry'
import { MikroEntityKind } from '@/core/linkers'
import { PageAction } from '@/core/ui/page-action'
import { FlaskConical, PlusIcon } from 'lucide-react'
import { useMemo } from 'react'
import { type EntityKindFilter, type EntityKindOrder, KindCategory } from '../api/graphql'
import { useKnowledgeFilters, useUrlPick } from '../components/knowledge/filters'
import { CategoryPicker, categoryOf } from '../components/knowledge/pickers'
import { EntityKindList } from '../components/lists/KnowledgeLists'
import { MIKRO_HELP } from '../help'

/** Kinds of things, and the regions measurements name: one category pill tells them apart. */
const Page = () => {
  const { openDialog } = useDialog()
  const category = useUrlPick('category')
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: 'Search kinds…',
    sorts: { createdAt: 'Date created', label: 'Label', key: 'Key' },
    defaultSort: 'createdAt',
    extra: category
  })
  const picked = categoryOf(category.value)
  const filters: EntityKindFilter = useMemo(
    () => ({ ...base, ...(picked ? { category: [picked] } : {}) }),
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
            icon={<FlaskConical className="h-4 w-4" />}
            onClick={() =>
              openDialog('createentitykind', { category: KindCategory.Reagent }, { size: 'medium' })
            }
          >
            New Reagent
          </PageAction>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() =>
              openDialog(
                'createentitykind',
                { category: categoryOf(category.value) },
                { size: 'medium' }
              )
            }
          >
            New Kind
          </PageAction>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {bar(<CategoryPicker pick={category} regions />)}
        <EntityKindList filters={filters} ordering={ordering as EntityKindOrder[]} />
      </div>
    </MikroEntityKind.ListPage>
  )
}

export default Page
