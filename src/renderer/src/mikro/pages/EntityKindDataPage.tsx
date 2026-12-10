import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroEntityKind } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { ArrowLeft } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useGetEntityKindQuery } from "../api/graphql";
import { KindTile } from "../components/entity/kindIcons";
import { HomeResultsProvider } from "../components/home/homeResults";
import { RecentData } from "../components/home/RecentData";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { MIKRO_HELP } from "../help";

/**
 * The data measuring something of a kind, as the home page draws its recent
 * data: parentless data only (an upload, an image that came on its own),
 * newest first, what was computed from it reached from its card.
 */
export const EntityKindDataPage = asDetailQueryRoute(useGetEntityKindQuery, ({ data }) => {
  const kind = data.entityKind;
  const navigate = useNavigate();
  const filters = useMemo(() => ({ about: { kind: kind.id } }), [kind.id]);
  return (
    <MikroEntityKind.ModelPage
      object={kind}
      title={`Data · ${kind.label}`}
      help={MIKRO_HELP.entityKindData}
      crumbs={{ [kind.id]: kind.label }}
      pageActions={
        <PageAction alwaysShow size="sm" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate(MikroEntityKind.linkBuilder(kind.id))}>
          Back to {kind.label}
        </PageAction>
      }
    >
      <PageBody>
        <ObjectHeader tile={<KindTile kind={kind} size="lg" />} title={`Data measuring ${kind.label}`} meta="Uploads and data that came on its own, newest first. What was made from it is on its card." />
        <HomeResultsProvider>
          <RecentData filters={filters} title="Latest data" empty={`No data measures a ${kind.label} yet.`} />
        </HomeResultsProvider>
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default EntityKindDataPage;
