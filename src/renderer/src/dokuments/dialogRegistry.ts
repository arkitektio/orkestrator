import { ArchiveFileForm } from "./forms/ArchiveFileForm";

/**
 * dokuments' dialogs, by id (a `dialogs` builtin). Its own file, apart from
 * `module.tsx`, so the host can type `openDialog` from it.
 */
export const DOKUMENTS_DIALOGS = {
  dokumentsarchivefile: ArchiveFileForm,
};
