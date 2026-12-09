import { Checkbox } from "@/core/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { cn } from "@/core/util/utils";
import { isOrderedList } from "@platejs/list";
import { useTodoListElement, useTodoListElementState } from "@platejs/list/react";
import { useToggleButton, useToggleButtonState } from "@platejs/toggle/react";
import { AlertTriangle, ChevronRight, Info, Lightbulb, OctagonAlert, type LucideIcon } from "lucide-react";
import type { TElement, TListElement } from "platejs";
import { PlateElement, PlateLeaf, type PlateElementProps, type PlateLeafProps, type RenderNodeWrapper, useEditorRef, useReadOnly } from "platejs/react";

/** The blocks of a document beyond paragraphs, quotes and links, each drawn the one way. */

export const H1Element = (props: PlateElementProps) => <PlateElement {...props} as="h1" className="mt-6 mb-2 text-xl font-semibold tracking-tight first:mt-0" />;
export const H2Element = (props: PlateElementProps) => <PlateElement {...props} as="h2" className="mt-5 mb-1.5 text-lg font-semibold first:mt-0" />;
export const H3Element = (props: PlateElementProps) => <PlateElement {...props} as="h3" className="mt-4 mb-1 text-base font-semibold first:mt-0" />;

export const BlockquoteElement = (props: PlateElementProps) => (
  <PlateElement {...props} as="blockquote" className="my-2 border-l-2 pl-3 text-muted-foreground" />
);

/** A divider: void, selected as a whole. */
export const HrElement = (props: PlateElementProps) => (
  <PlateElement {...props} className="py-3">
    <div contentEditable={false}>
      <hr className="h-px border-none bg-border" />
    </div>
    {props.children}
  </PlateElement>
);

export const HighlightLeaf = (props: PlateLeafProps) => <PlateLeaf {...props} as="mark" className="rounded-sm bg-primary/20 px-0.5 text-inherit" />;

export const KbdLeaf = (props: PlateLeafProps) => (
  <PlateLeaf {...props} as="kbd" className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.8em] shadow-[0_1px_0_var(--border)]" />
);

/** What a callout says it is: each with its icon and tint. Safety and critical take the alert colours, the rest the brand's. */
export const CALLOUT_VARIANTS = {
  note: { label: "Note", icon: Info, className: "border-primary/30 bg-primary/5 [&_[data-callout-icon]]:text-primary" },
  tip: { label: "Tip", icon: Lightbulb, className: "border-chart-2/40 bg-chart-2/5 [&_[data-callout-icon]]:text-chart-2" },
  warning: { label: "Safety", icon: AlertTriangle, className: "border-amber-500/40 bg-amber-500/5 [&_[data-callout-icon]]:text-amber-600 dark:[&_[data-callout-icon]]:text-amber-400" },
  critical: { label: "Critical step", icon: OctagonAlert, className: "border-destructive/40 bg-destructive/5 [&_[data-callout-icon]]:text-destructive" },
} as const satisfies Record<string, { label: string; icon: LucideIcon; className: string }>;
export type CalloutVariant = keyof typeof CALLOUT_VARIANTS;

const variantOf = (element: TElement): CalloutVariant => {
  const variant = (element as TElement & { variant?: string }).variant;
  return variant && variant in CALLOUT_VARIANTS ? (variant as CalloutVariant) : "note";
};

/** A boxed note: its icon says the sort and, while editing, changes it. */
export const CalloutElement = (props: PlateElementProps) => {
  const editor = useEditorRef();
  const readOnly = useReadOnly();
  const variant = variantOf(props.element);
  const { icon: Icon, label, className } = CALLOUT_VARIANTS[variant];
  const marker = <Icon data-callout-icon className="size-4" aria-label={label} />;
  return (
    <PlateElement {...props} className={cn("my-2 flex gap-2.5 rounded-md border px-3 py-2.5", className)}>
      <div contentEditable={false} className="flex h-6 shrink-0 items-center select-none">
        {readOnly ? (
          marker
        ) : (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger className="rounded p-0.5 hover:bg-muted" title={`${label}: change`} onMouseDown={(e) => e.preventDefault()}>
              {marker}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
              {Object.entries(CALLOUT_VARIANTS).map(([key, option]) => (
                <DropdownMenuItem key={key} onSelect={() => editor.tf.setNodes({ variant: key }, { at: props.path })}>
                  <option.icon className="size-4" /> {option.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="min-w-0 flex-1">{props.children}</div>
    </PlateElement>
  );
};

/** A heading that folds away the indented blocks under it. Open or shut is the reader's, never stored. */
export const ToggleElement = (props: PlateElementProps) => {
  const state = useToggleButtonState(props.element.id as string);
  const { buttonProps, open } = useToggleButton(state);
  return (
    <PlateElement {...props} className="relative pl-6">
      <button
        type="button"
        contentEditable={false}
        aria-label={open ? "Fold" : "Unfold"}
        aria-expanded={open}
        className="absolute top-0.5 left-0 flex size-5 items-center justify-center rounded text-muted-foreground select-none hover:bg-muted"
        {...buttonProps}
      >
        <ChevronRight className={cn("size-4 transition-transform duration-75", open && "rotate-90")} />
      </button>
      {props.children}
    </PlateElement>
  );
};

/** Columns side by side; dashed while editing, so an empty one can be found. */
export const ColumnGroupElement = (props: PlateElementProps) => (
  <PlateElement {...props} className="my-2">
    <div className="flex gap-4">{props.children}</div>
  </PlateElement>
);

export const ColumnElement = (props: PlateElementProps) => {
  const readOnly = useReadOnly();
  const width = (props.element as TElement & { width?: string }).width;
  return (
    <PlateElement {...props} className={cn("min-w-0 flex-1", !readOnly && "rounded-md border border-dashed border-border/70 px-2 py-1")} style={{ flexBasis: width ?? "100%" }}>
      {props.children}
    </PlateElement>
  );
};

/** A checklist item's box: ticked while writing, inert while reading. */
const TodoMarker = (props: PlateElementProps) => {
  const state = useTodoListElementState({ element: props.element as TListElement });
  const { checkboxProps } = useTodoListElement(state);
  const readOnly = useReadOnly();
  return (
    <div contentEditable={false}>
      <Checkbox className={cn("absolute top-1 -left-6", readOnly && "pointer-events-none")} {...checkboxProps} />
    </div>
  );
};

/** A flat indent-list block drawn inside its `<ul>`/`<ol>`; a checklist item gets its box. */
const ListItem = (props: PlateElementProps) => {
  const element = props.element as TListElement;
  const todo = element.listStyleType === "todo";
  const Tag = isOrderedList(element) ? "ol" : "ul";
  return (
    <Tag className="relative m-0 p-0" style={{ listStyleType: todo ? "none" : element.listStyleType }} start={element.listStart}>
      {todo && <TodoMarker {...props} />}
      <li className={cn(todo && "list-none", todo && element.checked && "text-muted-foreground line-through")}>{props.children}</li>
    </Tag>
  );
};

export const BlockList: RenderNodeWrapper = (props) => {
  if (!props.element.listStyleType) return;
  return (inner) => <ListItem {...inner} />;
};
