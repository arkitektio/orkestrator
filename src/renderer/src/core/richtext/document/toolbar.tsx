import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { Separator } from "@/core/ui/separator";
import { cn } from "@/core/util/utils";
import { flip, offset, useFloatingToolbar, useFloatingToolbarState } from "@platejs/floating";
import { Bold, ChevronDown, Code, Highlighter, Italic, List, ListChecks, ListOrdered, Plus, Strikethrough, Subscript, Superscript, Underline } from "lucide-react";
import { KEYS, type TElement } from "platejs";
import { useEditorId, useEditorRef, useEditorSelector, useEventEditorValue } from "platejs/react";
import React from "react";
import { EquationTools, LinkTool, ListTool, MarkTool } from "../RichText";
import { type BlockCommand, BLOCK_COMMANDS, blockKindOf, setBlockType, TEXT_COMMANDS } from "./commands";

/** The kinds of text a block can be turned into from the toolbar, keeping what is written. */
const TURNABLE: readonly string[] = [KEYS.p, KEYS.h1, KEYS.h2, KEYS.h3, KEYS.blockquote];
const TURN_INTO = TEXT_COMMANDS.filter((command) => TURNABLE.includes(command.id));

const keepCaret = (event: React.MouseEvent) => event.preventDefault();

/** "Text ▾": what the caret's block is, and what it can become. */
const TurnInto = () => {
  const editor = useEditorRef();
  const kind = useEditorSelector((e) => {
    const block = e.api.block({ highest: false })?.[0] as TElement | undefined;
    return block ? blockKindOf(block) : KEYS.p;
  }, []);
  const current = TURN_INTO.find((command) => command.id === kind) ?? TURN_INTO[0]!;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="flex h-8 items-center gap-1 rounded-md px-2 text-sm hover:bg-muted" onMouseDown={keepCaret}>
        <current.icon className="size-4" />
        <span className="w-20 truncate text-left">{current.label}</span>
        <ChevronDown className="size-3 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
        {TURN_INTO.map((command) => (
          <DropdownMenuItem
            key={command.id}
            onSelect={() => {
              setBlockType(editor, command.id);
              editor.tf.focus();
            }}
          >
            <command.icon className="size-4" /> {command.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** "+ Insert ▾": the blocks beyond text, grouped as the slash menu groups them. */
const Insert = ({ extra = [] }: { extra?: readonly BlockCommand[] }) => {
  const editor = useEditorRef();
  const commands = [...BLOCK_COMMANDS, ...extra];
  const groups = [...new Set(commands.map((command) => command.group))];
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="flex h-8 items-center gap-1 rounded-md px-2 text-sm hover:bg-muted" onMouseDown={keepCaret}>
        <Plus className="size-4" /> Insert <ChevronDown className="size-3 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
        {groups.map((group, index) => (
          <React.Fragment key={group}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs text-muted-foreground">{group}</DropdownMenuLabel>
            {commands
              .filter((command) => command.group === group)
              .map((command) => (
                <DropdownMenuItem
                  key={command.id}
                  onSelect={() => {
                    editor.tf.focus();
                    command.run(editor);
                  }}
                >
                  <command.icon className="size-4" /> {command.label}
                </DropdownMenuItem>
              ))}
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const Marks = ({ more }: { more?: boolean }) => (
  <>
    <MarkTool mark={KEYS.bold} icon={Bold} label="Bold (⌘B)" />
    <MarkTool mark={KEYS.italic} icon={Italic} label="Italic (⌘I)" />
    <MarkTool mark={KEYS.underline} icon={Underline} label="Underline (⌘U)" />
    <MarkTool mark={KEYS.strikethrough} icon={Strikethrough} label="Strikethrough (⌘⇧X)" />
    <MarkTool mark={KEYS.highlight} icon={Highlighter} label="Highlight (⌘⇧H)" />
    {more && (
      <>
        <MarkTool mark={KEYS.code} icon={Code} label="Code (⌘E)" />
        <MarkTool mark={KEYS.sub} icon={Subscript} label="Subscript (⌘,)" />
        <MarkTool mark={KEYS.sup} icon={Superscript} label="Superscript (⌘.)" />
      </>
    )}
  </>
);

/** The document's fixed toolbar: block kind, marks, lists, link, and "Insert" for everything else. */
export const DocumentToolbar = ({ className, extra }: { className?: string; extra?: readonly BlockCommand[] }) => (
  <div className={cn("flex flex-wrap items-center gap-0.5", className)}>
    <TurnInto />
    <Separator orientation="vertical" className="mx-1 h-4" />
    <Marks more />
    <Separator orientation="vertical" className="mx-1 h-4" />
    <ListTool style="disc" icon={List} label="Bulleted list" />
    <ListTool style="decimal" icon={ListOrdered} label="Numbered steps" />
    <ListTool style="todo" icon={ListChecks} label="Checklist" />
    <Separator orientation="vertical" className="mx-1 h-4" />
    <LinkTool />
    <EquationTools />
    <Separator orientation="vertical" className="mx-1 h-4" />
    <Insert extra={extra} />
  </div>
);

/** Marks over a selection, where the hand already is. Hidden while nothing is selected. */
export const SelectionToolbar = () => {
  const editorId = useEditorId();
  const focusedEditorId = useEventEditorValue("focus");
  const state = useFloatingToolbarState({
    editorId,
    focusedEditorId,
    floatingOptions: { placement: "top", middleware: [offset(10), flip({ fallbackPlacements: ["bottom"], padding: 12 })] },
  });
  const { clickOutsideRef, hidden, props, ref } = useFloatingToolbar(state);
  if (hidden) return null;
  return (
    <div ref={clickOutsideRef}>
      <div ref={ref} {...props} className="z-50 flex items-center gap-0.5 rounded-md border border-border bg-popover p-1 shadow-md">
        <Marks />
      </div>
    </div>
  );
};
