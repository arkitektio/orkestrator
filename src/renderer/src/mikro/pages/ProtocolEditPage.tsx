import { useDialog } from "@/core/dialogs/registry";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
import { Sidebars } from "@/core/layout/Sidebars";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroEntity, MikroProtocol } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Check } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGetPlayableProtocolsQuery, useGetProtocolQuery } from "../api/graphql";
import { canPlay } from "../components/entity/roles";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { PROTOCOL_FORM, ProtocolEditor, ProtocolEditorRail, ProtocolSteps } from "../components/protocol/ProtocolEditor";
import { TemplatePicker } from "../components/protocol/TemplatePicker";
import { type ProtocolTemplate, templateValues } from "../components/protocol/templates";
import { MIKRO_HELP } from "../help";

const Save = ({ label = "Save" }: { label?: string }) => (
  <Button type="submit" form={PROTOCOL_FORM} variant="outline" size="sm">
    <Check className="mr-1 h-3 w-3" /> {label}
  </Button>
);

const RAIL = "Participants";

/** The sidebar while writing: who takes part and what is noted, named first in the steps. */
const Rail = () => (
  <Sidebars sidebarKey="ProtocolEdit" defaultTab={RAIL}>
    <Sidebars.Tab label={RAIL}>
      <ProtocolEditorRail />
    </Sidebars.Tab>
  </Sidebars>
);

/**
 * `/mikro/protocols/new`: write a protocol. With `?for=<entity>` (asked for
 * from "Record Event"), its first role admits that entity's kind, and saving
 * goes back to the entity with the event form open.
 */
export const NewProtocolPage = () => {
  const navigate = useNavigate();
  const { openDialog } = useDialog();
  const [params] = useSearchParams();
  const entity = params.get("for") ?? undefined;
  const { data, error, refetch } = useGetPlayableProtocolsQuery({ variables: { entity: entity ?? "" }, skip: !entity });
  const [template, setTemplate] = useState<ProtocolTemplate | null>(null);
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  const subject = data?.entity;
  const recordFor = entity && subject ? { entity, kind: { id: subject.kind.id, key: subject.kind.key, label: subject.kind.label, category: subject.kind.category } } : undefined;
  // Its first role is seeded from the entity, so it waits for it.
  const ready = !entity || !!subject;
  const meta = subject
    ? `A procedure done to things. Save it and you go on to record its first event for ${subject.name}.`
    : "A procedure done to things: an injection, a fixation, a slicing.";
  const header = <ObjectHeader tile={<IconTile icon={OBJECT_ICON.protocol} size="lg" />} title="New protocol" meta={meta} />;
  if (!template || !ready) {
    return (
      <PageLayout title="New protocol" help={MIKRO_HELP.protocolEdit}>
        <PageBody>
          {header}
          {ready && <TemplatePicker onPick={setTemplate} />}
        </PageBody>
      </PageLayout>
    );
  }
  return (
    <ProtocolEditor
      key={template.id}
      recordFor={recordFor}
      initial={templateValues(template, recordFor)}
      onCancel={() => setTemplate(null)}
      onSaved={(saved) => {
        const role = recordFor && saved.roles.find((candidate) => canPlay(candidate, recordFor.kind));
        if (!recordFor) return navigate(MikroProtocol.linkBuilder(saved.id), { replace: true });
        navigate(MikroEntity.linkBuilder(recordFor.entity), { replace: true });
        // No role it can fill after all: the entity's Record Event lists what does.
        if (role) openDialog("recordevent", { protocol: saved.id, entity: recordFor.entity, role: role.key }, { size: "large" });
      }}
    >
      <PageLayout title="New protocol" help={MIKRO_HELP.protocolEdit} pageActions={<Save label={recordFor ? "Save and record" : "Save"} />} sidebars={<Rail />}>
        <PageBody>
          <ProtocolSteps
            head={template.id !== "blank" && <span>From {template.label}</span>}
            meta={meta}
          />
        </PageBody>
      </PageLayout>
    </ProtocolEditor>
  );
};

/** `/mikro/protocols/:id/edit`: its steps in the middle, its roles and parameters at the side; the save is its next version. */
export const EditProtocolPage = asDetailQueryRoute(useGetProtocolQuery, ({ data }) => {
  const protocol = data.protocol;
  const navigate = useNavigate();
  const back = () => navigate(MikroProtocol.linkBuilder(protocol.id));
  return (
    <ProtocolEditor key={protocol.id} protocol={protocol} onCancel={back} onSaved={back}>
      <MikroProtocol.ModelPage
        object={protocol}
        title={`Edit · ${protocol.name}`}
        help={MIKRO_HELP.protocolEdit}
        crumbs={{ [protocol.id]: protocol.name }}
        pageActions={<Save />}
        additionalSidebars={
          <Sidebars.Tab label={RAIL}>
            <ProtocolEditorRail />
          </Sidebars.Tab>
        }
        defaultSidebar={RAIL}
        sidebarKey="ProtocolEdit"
      >
        <PageBody>
          <ProtocolSteps
            head={<span>Editing</span>}
            meta="Saving makes its next version. Events already recorded keep the version they followed."
          />
        </PageBody>
      </MikroProtocol.ModelPage>
    </ProtocolEditor>
  );
});
