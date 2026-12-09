import { MikroFolder } from "@/core/linkers";
import { reportError } from "@/core/notify";
import { useSmartDrop } from "@/core/smart/hooks";
import { cn } from "@/core/util/utils";
import { Structure } from "@/core/types";
import { DragSession } from "@/core/dnd/engine";
import { smartDragStructures } from "@/core/smart/dragPayload";
import { FilingTarget, refusesInto, useFileIntoFolder } from "./useFileIntoFolder";

type PathFolder = { id: string; name: string };

/**
 * A folder above this one, as a crumb in the page's top breadcrumbs: its name,
 * and a place to drop things to move them there, the way a file manager's
 * address bar takes a drag. The crumb itself is the link.
 */
const FolderCrumb = ({ folder, target }: { folder: PathFolder; target: FilingTarget }) => {
  const fileInto = useFileIntoFolder();
  const [{ isOver }, dropRef] = useSmartDrop(
    (structures: Structure[]) => {
      fileInto(structures, target).catch((error) => reportError(error, `Couldn't move the items into “${folder.name}”`));
    },
    {
      // A drag that holds only folders this one sits inside (or itself) has
      // nowhere to go here: no highlight, no drop.
      accepts: (session: DragSession) => {
        const structures = smartDragStructures(session);
        return structures === null || structures.some((entry) => !refusesInto(target, entry));
      },
    },
  );
  return (
    <span ref={dropRef} className={cn("rounded px-1 -mx-1 transition-colors", isOver && "bg-primary/15 text-primary ring-1 ring-primary/60")}>
      {folder.name}
    </span>
  );
};

/** The folders above one, outermost first, as the page's breadcrumb `trail`: each links back and takes a drop. */
export const folderTrail = (ancestors: readonly PathFolder[]) =>
  ancestors.map((folder, index) => ({
    to: MikroFolder.linkBuilder(folder.id),
    // Each ancestor's own ancestors are the ones before it in the chain.
    label: <FolderCrumb folder={folder} target={{ id: folder.id, ancestorIds: ancestors.slice(0, index).map((above) => above.id) }} />,
  }));
