import { cn } from "@/core/util/utils";
import { useDraggable, useDropLine } from "@platejs/dnd";
import { GripVertical } from "lucide-react";
import { isType, KEYS } from "platejs";
import { MemoizedChildren, type PlateElementProps, type RenderNodeWrapper } from "platejs/react";
import { memo } from "react";

/** Blocks that move only with what holds them. */
const FIXED = [KEYS.column];

/**
 * A grip in the left gutter of every top-level block, and of each block in a
 * column: drag it to move the block, a line shows where it lands. The editor
 * leaves a gutter for it (`pl-8` on the content). A title has none.
 */
export const BlockDraggable: RenderNodeWrapper = ({ editor, element, path }) => {
  if (editor.dom.readOnly || isType(editor, element, FIXED)) return;
  // A document's title stays first (`title.ts`).
  if ((element as { title?: unknown }).title === true) return;
  const topLevel = path.length === 1;
  const inColumn = path.length === 3 && editor.api.some({ at: path, match: { type: editor.getType(KEYS.column) } });
  if (!topLevel && !inColumn) return;
  return (props) => <Draggable {...props} />;
};

const Draggable = (props: PlateElementProps) => {
  const { isDragging, nodeRef, handleRef } = useDraggable({ element: props.element });
  return (
    <div className={cn("group/block relative", isDragging && "opacity-50")}>
      <div contentEditable={false} className="absolute top-0 -left-7 flex h-[1.6em] items-center opacity-0 transition-opacity group-hover/block:opacity-100">
        <button
          ref={handleRef}
          type="button"
          aria-label="Drag to move"
          title="Drag to move"
          data-plate-prevent-deselect
          className="flex h-6 w-5 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      </div>
      <div ref={nodeRef} className="flow-root">
        <MemoizedChildren>{props.children}</MemoizedChildren>
        <DropLine />
      </div>
    </div>
  );
};

const DropLine = memo(function DropLine() {
  const { dropLine } = useDropLine();
  if (!dropLine) return null;
  return <div contentEditable={false} className={cn("absolute inset-x-0 h-0.5 bg-primary/60", dropLine === "top" ? "-top-px" : "-bottom-px")} />;
});
