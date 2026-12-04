import { UploadOptions } from "@/core/datalayer/hooks/useUpload";
import { useUpload, type UploadRefs } from "@/core/datalayer/UploadProvider";
import { splitDrop, type DroppedFolder } from "@/core/datalayer/upload/dropped";
import { acceptsFiles } from "@/core/dnd/files";
import { useDropTarget } from "@/core/dnd/react";
import { toast } from "@/core/notify";

export type ElectronFile = File & { path: string };

export type UploadFunc = (
  file: ElectronFile,
  options: UploadOptions,
) => Promise<string>;
/** Registers the uploaded store; returning what it created links the island's row to it. */
export type CreateFunc = (file: ElectronFile, key: string) => Promise<UploadRefs | void>;
/** Takes a dropped folder, tree and all: the service rebuilds it in its own terms. */
export type UploadFolderFunc = (folder: DroppedFolder) => void;

export const UploadWrapper = ({ uploadFile, createFile, uploadFolder, children }: {
  uploadFile: UploadFunc;
  createFile: CreateFunc;
  /** Left out, a dropped folder is refused with a word: only the files in a drop go up. */
  uploadFolder?: UploadFolderFunc;
  children: React.ReactNode;
}) => {
  const { startUpload } = useUpload();

  const { ref, isOver } = useDropTarget({
    accepts: acceptsFiles,
    onDrop: (payload) => {
      if (payload.origin !== "external") return;
      // The browser's own File objects: `window.api.getFilePath` needs them.
      void splitDrop(payload.files).then(({ files, folders }) => {
        files.forEach((file) => {
          startUpload(
            file,
            async (file, { id, onProgress, signal }) => {
              return await uploadFile(file as ElectronFile, { id, onProgress, signal });
            },
            async (file, key) => {
              return await createFile(file as ElectronFile, key);
            }
          ).catch(console.error);
        });
        if (folders.length === 0) return;
        if (uploadFolder) {
          folders.forEach(uploadFolder);
        } else {
          toast.warning("Folders can't be uploaded here", {
            description: "Drop the files inside them instead.",
          });
        }
      });
    },
  });

  return (
    <div className="w-full h-full relative" ref={ref}>
      {isOver && (
        <div className="absolute inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center border-2 border-dashed border-primary rounded-lg pointer-events-none">
          <p className="text-2xl font-semibold text-primary">
            {uploadFolder ? "Drop files or folders to upload" : "Drop files to upload"}
          </p>
        </div>
      )}
      {children}
    </div>
  );
};
