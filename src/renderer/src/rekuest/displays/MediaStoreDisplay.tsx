import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";
import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { DisplayLine, DisplayLinePlaceholder } from "@/core/smart/display/DisplayLine";
import { showsCard, type DisplayWidgetProps } from "@/core/smart/display/registry";
import { cn } from "@/core/util/utils";
import { useRekuest } from "../api/hooks";
import { getRekuestMediaUrl } from "../datalayer/rekuestAccess";

/** `@rekuest/mediastore` elsewhere: the picture a task made (`render_blok`). */
export const MediaStoreDisplay = (props: DisplayWidgetProps) => {
  const client = useRekuest();
  const datalayer = useDatalayerEndpoint();
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!datalayer) return;
    let current = true;
    getRekuestMediaUrl({ id: props.id, key: "", bucket: "" }, client, datalayer).then(
      (signed) => current && setUrl(signed),
      () => current && setUrl(undefined),
    );
    return () => {
      current = false;
    };
  }, [client, datalayer, props.id]);

  if (!url) return <DisplayLinePlaceholder {...props} icon={ImageIcon} />;
  if (!showsCard(props.variant) || props.small || props.context === "command") {
    return <DisplayLine {...props} link={false} thumbnail={url} title="Picture" />;
  }
  return <img src={url} alt="The picture this made" className={cn("max-h-96 max-w-full rounded-md object-contain", props.className)} />;
};
