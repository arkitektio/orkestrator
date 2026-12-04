import { MikroFolder } from "@/core/linkers";
import { reportError } from "@/core/notify";
import { useSmartDrop } from "@/core/smart/hooks";
import { Button } from "@/core/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { cn } from "@/core/util/utils";
import { Structure } from "@/core/types";
import { ArrowUp, ChevronRight, Folder, MoreHorizontal } from "lucide-react";
import { usePaneNavigate } from "@/core/tabs/usePaneNavigate";
import { DragSession } from "@/core/dnd/engine";
import { smartDragStructures } from "@/core/smart/dragPayload";
import { FilingTarget, refusesInto, useFileIntoFolder } from "./useFileIntoFolder";

type PathFolder = { id: string; name: string };

/** Past this many ancestors the middle ones fold into a "…" menu. */
const VISIBLE_HEAD = 1;
const VISIBLE_TAIL = 2;

/**
 * One folder of the path: a link to it, and a place to drop things to move
 * them there — the way a file manager's address bar takes a drag.
 */
const PathSegment = (props: { folder: PathFolder; target: FilingTarget }) => {
  const fileInto = useFileIntoFolder();
  const [{ isOver }, dropRef] = useSmartDrop(
    (structures: Structure[]) => {
      fileInto(structures, props.target).catch((error) =>
        reportError(error, `Couldn't move the items into “${props.folder.name}”`),
      );
    },
    {
      // A drag that holds only folders this one sits inside (or itself) has
      // nowhere to go here: no highlight, no drop.
      accepts: (session: DragSession) => {
        const structures = smartDragStructures(session);
        return structures === null || structures.some((entry) => !refusesInto(props.target, entry));
      },
    },
  );

  return (
    <div ref={dropRef} className="min-w-0">
      <MikroFolder.DetailLink
        object={props.folder}
        className={cn(
          "block max-w-[14rem] truncate rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
          isOver && "bg-primary/15 text-primary ring-1 ring-primary/60",
        )}
      >
        {props.folder.name}
      </MikroFolder.DetailLink>
    </div>
  );
};

const Separator = () => <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />;

/**
 * Where this folder sits: an Up button, then every folder above it, outermost
 * first, ending in the folder itself. Each ancestor links back and takes a
 * drop. Long paths keep their ends and fold the middle into "…".
 */
export const FolderPathBar = (props: {
  folder: PathFolder;
  /** Outermost first, the folder's own parent last (`Folder.ancestors`). */
  ancestors: readonly PathFolder[];
}) => {
  const navigate = usePaneNavigate();
  const { ancestors } = props;
  const parent = ancestors[ancestors.length - 1];

  // Each ancestor's own ancestors are the ones before it in the chain.
  const targetAt = (index: number): FilingTarget => ({
    id: ancestors[index].id,
    ancestorIds: ancestors.slice(0, index).map((folder) => folder.id),
  });

  const folded = ancestors.length > VISIBLE_HEAD + VISIBLE_TAIL + 1;
  const head = folded ? ancestors.slice(0, VISIBLE_HEAD) : ancestors;
  const middle = folded ? ancestors.slice(VISIBLE_HEAD, ancestors.length - VISIBLE_TAIL) : [];
  const tailStart = ancestors.length - VISIBLE_TAIL;

  return (
    <nav aria-label="Folder path" className="flex min-w-0 items-center gap-1 text-sm">
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        title={parent ? `Up to “${parent.name}” (Backspace)` : "Already at the top"}
        aria-label="Up to the parent folder"
        disabled={!parent}
        onClick={() => parent && navigate(MikroFolder.linkBuilder(parent.id))}
      >
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Folder className="mx-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      {head.map((folder, index) => (
        <div key={folder.id} className="flex min-w-0 items-center gap-1">
          <PathSegment folder={folder} target={targetAt(index)} />
          <Separator />
        </div>
      ))}
      {folded ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label="More of the path">
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {middle.map((folder) => (
                <DropdownMenuItem
                  key={folder.id}
                  onSelect={() => navigate(MikroFolder.linkBuilder(folder.id))}
                >
                  <Folder className="mr-2 h-3.5 w-3.5" />
                  {folder.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Separator />
          {ancestors.slice(tailStart).map((folder, offset) => (
            <div key={folder.id} className="flex min-w-0 items-center gap-1">
              <PathSegment folder={folder} target={targetAt(tailStart + offset)} />
              <Separator />
            </div>
          ))}
        </>
      ) : null}
      <span className="truncate px-1.5 font-medium text-foreground" aria-current="page">
        {props.folder.name}
      </span>
    </nav>
  );
};
