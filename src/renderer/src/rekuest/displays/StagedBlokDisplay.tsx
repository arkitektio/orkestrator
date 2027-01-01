import { useEffect, useState } from "react";
import { PencilRuler } from "lucide-react";
import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { DisplayLine, DisplayLinePlaceholder } from "@/core/smart/display/DisplayLine";
import { showsCard, type DisplayWidgetProps } from "@/core/smart/display/registry";
import { useGetStagedBlokQuery, type MediaStoreFragment } from "../api/graphql";
import { useRekuest } from "../api/hooks";
import { BsxDraftPreview } from "../components/BsxDraftPreview";
import { getRekuestMediaUrl } from "../datalayer/rekuestAccess";

/** Where the draft's picture is read. Another picture is another store, so it is asked for anew. */
const usePicture = (preview: MediaStoreFragment | undefined) => {
  const client = useRekuest();
  const datalayer = useDatalayerEndpoint();
  const [signed, setSigned] = useState<{ id: string; url: string }>();

  useEffect(() => {
    if (!datalayer || !preview) return;
    let current = true;
    getRekuestMediaUrl(preview, client, datalayer).then(
      (url) => current && setSigned({ id: preview.id, url }),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [client, datalayer, preview]);

  return signed && signed.id === preview?.id ? signed.url : undefined;
};

/** `@rekuest/stagedblok` elsewhere: a draft somebody staged (`render_blok`), drawn with its sample values. */
export const StagedBlokDisplay = (props: DisplayWidgetProps) => {
  // Staged again, it is the same draft with other content: what is cached is only the first look.
  const { data } = useGetStagedBlokQuery({ variables: { id: props.id }, fetchPolicy: "cache-and-network" });
  const draft = data?.stagedBlok;
  // A chat attaches with `embed` and `small`: there the draft itself is what is shown.
  const asLine = props.variant !== "embed" && (!showsCard(props.variant) || props.small || props.context === "command");
  const picture = usePicture(asLine ? draft?.preview : undefined);

  if (!draft) return <DisplayLinePlaceholder {...props} icon={PencilRuler} />;
  if (asLine) return <DisplayLine {...props} link={false} icon={PencilRuler} thumbnail={picture} title={draft.name} meta={["draft"]} />;
  return (
    <div className={props.className} style={{ maxWidth: draft.width ?? undefined }}>
      <BsxDraftPreview title={draft.name} source={draft.source} demo={draft.demo} />
    </div>
  );
};
