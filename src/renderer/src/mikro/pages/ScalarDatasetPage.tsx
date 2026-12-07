import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroScalarDataset } from "@/core/linkers";
import { Hash } from "lucide-react";
import { useGetScalarDatasetQuery } from "../api/graphql";
import { scalarValue } from "../components/entity/scalarFacts";
import { IconTile } from "../components/knowledge/icons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { IdChip, Panel, StatusChip, When } from "../components/knowledge/parts";
import { MIKRO_HELP } from "../help";

export const ScalarDatasetPage = asDetailQueryRoute(useGetScalarDatasetQuery, ({ data }) => {
  const scalar = data.scalarDataset;
  const correction = scalar.supersededBy[0];
  return (
    <MikroScalarDataset.ModelPage
      object={scalar}
      title={scalar.name}
      help={MIKRO_HELP.scalarDataset}
      actions={<MikroScalarDataset.Actions object={scalar} />}
      pageActions={<MikroScalarDataset.ObjectButton alwaysShow object={scalar} />}
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={scalar.name}
            rows={[
              ["Key", <span key="key" className="font-mono">{scalar.key}</span>],
              ["Value", <span key="value" className="font-mono">{scalarValue(scalar)}</span>],
              ["Corrects", scalar.supersedes && <MikroScalarDataset.DetailLink key="supersedes" object={scalar.supersedes} className="text-foreground hover:underline">an earlier value</MikroScalarDataset.DetailLink>],
              ["Recorded", <When key="recorded" at={scalar.createdAt} />],
              ["Computed from", "Show Lineage in its menu"],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="ScalarDatasetDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={Hash} size="lg" />}
          title={scalar.name}
          trail={<MikroScalarDataset.ListLink className="hover:text-foreground hover:underline">Scalars</MikroScalarDataset.ListLink>}
          chips={
            <>
              <StatusChip status={correction ? "corrected" : "current"} />
              <IdChip value={scalar.key} />
            </>
          }
        />
        <Panel title="Value">
          <div className="py-4 text-center font-mono text-4xl tabular-nums">{scalarValue(scalar)}</div>
          {correction && (
            <p className="text-center text-sm text-muted-foreground">
              Corrected to{" "}
              <MikroScalarDataset.DetailLink object={correction} className="font-mono text-foreground underline">
                {scalarValue(correction)}
              </MikroScalarDataset.DetailLink>
            </p>
          )}
        </Panel>
      </PageBody>
    </MikroScalarDataset.ModelPage>
  );
});

export default ScalarDatasetPage;
