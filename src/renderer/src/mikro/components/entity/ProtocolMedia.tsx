import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { ImagePlugin, type PictureProps } from "@/core/richtext/document/DocumentEditor";
import { cn } from "@/core/util/utils";
import { useMikro } from "@/mikro/api/funcs";
import type { MediaStoreFragment } from "@/mikro/api/graphql";
import { uploadMediaBlob } from "@/mikro/components/scene/platform/sources/mediaUpload";
import { WithMikroMediaUrl } from "@/mikro/datalayer/mikroAccess";
import { ImageIcon } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef } from "react";

/**
 * A protocol's pictures: its document names each by MediaStore id, and the
 * protocol (or the version an event followed) lists the stores, which is what
 * a URL is signed from. Pictures uploaded in this edit are drawn from their
 * local preview until the save brings them back in this list.
 */
const ProtocolMediaContext = createContext<ReadonlyMap<string, MediaStoreFragment>>(new Map());

export const ProtocolMediaProvider = ({ media, children }: { media?: readonly MediaStoreFragment[] | null; children: ReactNode }) => {
  const byId = useMemo(() => new Map((media ?? []).map((m) => [m.id, m])), [media]);
  return <ProtocolMediaContext.Provider value={byId}>{children}</ProtocolMediaContext.Provider>;
};

const Placeholder = ({ className, label }: { className?: string; label?: string }) => (
  <div className={cn("relative flex aspect-video w-full items-center justify-center rounded-md bg-muted/50 text-xs text-muted-foreground", className)}>
    <ImageIcon className="size-4" />
    {label && <span className="ml-1.5">{label}</span>}
  </div>
);

/** A picture of the protocol's, by its id. */
export const ProtocolPicture = ({ media, alt, className }: PictureProps) => {
  const store = useContext(ProtocolMediaContext).get(media);
  if (!store) return <Placeholder className={className} label="Picture not available" />;
  return (
    // Sized while the URL is signed: the loader's viewport sentinel fills it.
    <div className="relative min-h-16">
      <WithMikroMediaUrl media={store}>{(url) => <img src={url} alt={alt} loading="lazy" className={className} />}</WithMikroMediaUrl>
    </div>
  );
};

/** The picture block of a protocol being read. */
export const protocolImageView = ImagePlugin.configure({ options: { Picture: ProtocolPicture } });

/**
 * The picture block of a protocol being written: uploads go to mikro's media
 * store. Stable across renders (the editor reads its plugins once); the
 * upload goes through whatever client and endpoint are current.
 */
export const useProtocolImagePlugin = () => {
  const client = useMikro();
  const datalayer = useDatalayerEndpoint();
  const current = useRef({ client, datalayer });
  useEffect(() => {
    current.current = { client, datalayer };
  }, [client, datalayer]);

  return useMemo(
    () =>
      ImagePlugin.configure({
        options: {
          Picture: ProtocolPicture,
          upload: async (file: File) => {
            const { client, datalayer } = current.current;
            if (!datalayer) throw new Error("There is no datalayer to upload the picture to");
            return uploadMediaBlob(client, datalayer, file, file.name);
          },
        },
      }),
    [],
  );
};
