import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { Badge } from "@/core/ui/badge";
import { ElectronFile, UploadWrapper } from "@/core/datalayer/upload/wrapper";
import { useUploadStore } from "@/core/datalayer/UploadProvider";
import { useMikroBigFileUpload } from "@/mikro/datalayer/useMikroBigFileUpload";
import { useMikroFolderTreeUpload } from "@/mikro/datalayer/useMikroFolderTreeUpload";
import { useCreateFile } from "@/mikro/api/hooks";
import { MikroFolder } from "@/core/linkers";
import { useCallback, useMemo } from "react";
import { useGetFolderQuery } from "../api/graphql";
import {
  FolderExplorerActions,
  FolderListExplorer,
  useFolderExplorer,
} from "../components/explorer/FolderListExplorer";
import { FolderPathBar } from "../components/folder/FolderPathBar";
import { FolderTitle } from "../components/folder/FolderTitle";
import { FolderInfoSidebar } from "../components/sidebars/FolderInfoSidebar";
import { MIKRO_HELP } from "../help";

const TPage = asDetailQueryRoute(useGetFolderQuery, ({ data }) => {
  const folder = data.folder;
  const explorerState = useFolderExplorer(folder);
  // Files dropped from the OS, or picked with "Upload files…", land in THIS
  // folder, not the default one — the `fromFileLike` mutation takes the folder
  // id, so nothing has to be moved afterwards.
  const performUpload = useMikroBigFileUpload();
  const createFile = useCreateFile(folder.id);
  // A dropped folder is rebuilt inside this one, merging with what is here.
  const uploadFolder = useMikroFolderTreeUpload(folder.id);
  const startUpload = useUploadStore((state) => state.startUpload);

  const uploadFiles = useCallback(
    (files: File[]) => {
      // The browser's own File objects: `window.api.getFilePath` needs them.
      for (const file of files) {
        startUpload(
          file,
          (upload, { id, onProgress, signal }) =>
            performUpload(upload as ElectronFile, { id, onProgress, signal }),
          (upload, key) => createFile(upload as ElectronFile, key),
        ).catch(console.error);
      }
    },
    [startUpload, performUpload, createFile],
  );

  const ancestorIds = useMemo(() => folder.ancestors.map((ancestor) => ancestor.id), [folder.ancestors]);
  const itemCount = explorerState.filteredAndSortedData.length;

  return (
    <MikroFolder.ModelPage
      title={folder?.name}
      object={folder}
      help={MIKRO_HELP.folder}
      // The contents fill the middle, everything *about* the folder lives in the
      // rail — the same split as the dataset pages.
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <FolderInfoSidebar folder={folder} />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      // New folder, view mode, refresh and paging belong to the page, not to
      // the list — the explorer's own row keeps only search, type and sort.
      pageActions={
        <FolderExplorerActions folder={folder} explorerState={explorerState} />
      }
    >
      <div className="flex h-full w-full flex-col gap-2">
        {/* The breadcrumb trail above only knows the route (".../folders/5"),
            so the folder's own path sits here: Up, every folder above it (each
            a link and a drop target), then the folder. Inset to the explorer's
            row content (card border + row `px-3`). */}
        <div className="flex flex-col gap-1 px-2 pt-1">
          <FolderPathBar folder={folder} ancestors={folder.ancestors} />
          <div className="px-1.5">
            <FolderTitle folder={folder} />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {folder.description && <span className="truncate">{folder.description}</span>}
              <Badge variant="outline" className="text-[0.625rem]">
                {itemCount} item{itemCount === 1 ? "" : "s"}
              </Badge>
            </div>
          </div>
        </div>

        {/* `min-h-0` so the explorer's own scroll container is what scrolls,
            rather than the page growing and taking the title off screen. */}
        <div className="min-h-0 flex-1">
          {/* Dropping files from the OS uploads them into this folder. The
              explorer's own drop target only accepts structures, so a file
              drag falls through to this one — innermost-wins never applies,
              the two never both accept the same drag. */}
          <UploadWrapper uploadFile={performUpload} createFile={createFile} uploadFolder={uploadFolder}>
            <FolderListExplorer
              folder={folder}
              ancestorIds={ancestorIds}
              explorerState={explorerState}
              uploadFiles={uploadFiles}
            />
          </UploadWrapper>
        </div>
      </div>
    </MikroFolder.ModelPage>
  );
});


export default TPage;
