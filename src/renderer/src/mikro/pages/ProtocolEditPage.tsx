import { useDialog } from "@/core/dialogs/registry";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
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
import { PROTOCOL_FORM, ProtocolEditor } from "../components/protocol/ProtocolEditor";
import { TemplatePicker } from "../components/protocol/TemplatePicker";
import { type ProtocolTemplate, templateValues } from "../components/protocol/templates";
import { MIKRO_HELP } from "../help";

const Save = ({ label = "Save" }: { label?: string }) => (
  <Button type="submit" form={PROTOCOL_FORM} variant="outline" size="sm">
    <Check className="mr-1 h-3 w-3" /> {label}
  </Button>
);

const Trail = () => (
  <MikroProtocol.ListLink className="hover:text-foreground hover:underline">Protocols</MikroProtocol.ListLink>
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
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;
  const subject = data?.entity;
  const recordFor = entity && subject ? { entity, kind: { id: subject.kind.id, key: subject.kind.key, label: subject.kind.label, category: subject.kind.category } } : undefined;
  const [template, setTemplate] = useState<ProtocolTemplate | null>(null);
  return (
    <PageLayout title="New protocol" help={MIKRO_HELP.protocolEdit} pageActions={template && <Save label={recordFor ? "Save and record" : "Save"} />}>
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={OBJECT_ICON.protocol} size="lg" />}
          title={template && template.id !== "blank" ? `New protocol · ${template.label}` : "New protocol"}
          trail={<Trail />}
          meta={
            subject
              ? `A procedure done to things. Save it and you go on to record its first event for ${subject.name}.`
              : "A procedure done to things: an injection, a fixation, a slicing."
          }
        />
        {/* Its first role is seeded from the entity, so it waits for it. */}
        {(!entity || subject) && !template && <TemplatePicker onPick={setTemplate} />}
        {(!entity || subject) && template && (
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
          />
        )}
      </PageBody>
    </PageLayout>
  );
};

/** `/mikro/protocols/:id/edit`: its steps, roles and parameters; the save is its next version. */
export const EditProtocolPage = asDetailQueryRoute(useGetProtocolQuery, ({ data }) => {
  const protocol = data.protocol;
  const navigate = useNavigate();
  const back = () => navigate(MikroProtocol.linkBuilder(protocol.id));
  return (
    <MikroProtocol.ModelPage object={protocol} title={`Edit · ${protocol.name}`} help={MIKRO_HELP.protocolEdit} pageActions={<Save />}>
      <PageBody>
        <ObjectHeader
          tile={<IconTile icon={OBJECT_ICON.protocol} size="lg" />}
          title={`Edit ${protocol.name}`}
          trail={
            <>
              <Trail />
              <span>/</span>
              <MikroProtocol.DetailLink object={protocol} className="hover:text-foreground hover:underline">
                {protocol.name}
              </MikroProtocol.DetailLink>
            </>
          }
          meta="Saving makes its next version. Events already recorded keep the version they followed."
        />
        <ProtocolEditor key={protocol.id} protocol={protocol} onCancel={back} onSaved={back} />
      </PageBody>
    </MikroProtocol.ModelPage>
  );
});
