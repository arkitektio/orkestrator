import { useNavigate } from "react-router-dom";
import { newProtocolLink } from "../components/protocol/links";
import { MikroProtocol } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { PlusIcon } from "lucide-react";
import { useMemo } from "react";
import type { ProtocolFilter, ProtocolOrder } from "../api/graphql";
import { useKnowledgeFilters, useUrlPick } from "../components/knowledge/filters";
import { CategoryPicker, categoryOf } from "../components/knowledge/pickers";
import { ProtocolList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const navigate = useNavigate();
  const uses = useUrlPick("uses");
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search protocols…",
    sorts: { createdAt: "Date created", name: "Name" },
    defaultSort: "createdAt",
    extra: uses,
  });
  const picked = categoryOf(uses.value);
  const filters: ProtocolFilter = useMemo(() => ({ ...base, ...(picked ? { uses: picked } : {}) }), [base, picked]);
  return (
    <MikroProtocol.ListPage
      title="Protocols"
      help={MIKRO_HELP.protocols}
      pageActions={
        <PageAction alwaysShow size="sm" icon={<PlusIcon className="h-4 w-4" />} onClick={() => navigate(newProtocolLink())}>
          New Protocol
        </PageAction>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {bar(<CategoryPicker pick={uses} label="Takes anything" />)}
        <ProtocolList filters={filters} ordering={ordering as ProtocolOrder[]} />
      </div>
    </MikroProtocol.ListPage>
  );
};

export default Page;
