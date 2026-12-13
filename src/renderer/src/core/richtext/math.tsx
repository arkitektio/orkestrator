/**
 * Equations in rich text: a block (`equation`, centred on its own line) and an inline one
 * (`inline_equation`, in the flow of a sentence), each a void node carrying `texExpression`.
 * Plate's math plugin owns the nodes, their insert transforms and the input rules (`$x^2$`
 * typed inline, `$$` + Enter for a block); the app draws them with its KaTeX renderer and
 * edits them in a popover with a live preview.
 */
import { Button } from "@/core/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/core/ui/popover";
import { Tex } from "@/core/ui/tex";
import { Textarea } from "@/core/ui/textarea";
import { cn } from "@/core/util/utils";
import { insertEquation, insertInlineEquation, MathRules } from "@platejs/math";
import { EquationPlugin, InlineEquationPlugin, useEquationInput } from "@platejs/math/react";
import { Radical, Sigma } from "lucide-react";
import type { TEquationElement } from "platejs";
import { PlateElement, type PlateElementProps, useEditorRef, useReadOnly, useSelected } from "platejs/react";
import { type ChangeEvent, type ReactNode, useState } from "react";

/** Ready-made formulas for the empty editor: something to start from. */
const EXAMPLES = ["\\frac{a}{b}", "x^{2}", "\\sqrt{x}", "\\sum_{i=1}^{n} x_i", "\\int_0^\\infty f(t)\\,dt", "\\alpha \\beta \\gamma"];

/** The TeX source, edited live: Enter closes (Shift+Enter for a new line), Escape undoes an inline one. */
const EquationEditor = ({ inline, onClose }: { inline: boolean; onClose: () => void }) => {
  const { props, ref, onSubmit } = useEquationInput({ isInline: inline, open: true, onClose });
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        ref={ref}
        {...props}
        onKeyDown={(e) => {
          // A block may run over several lines: Shift+Enter breaks, Enter is done.
          if (e.key === "Enter" && e.shiftKey && !inline) return;
          props.onKeyDown(e);
        }}
        spellCheck={false}
        placeholder={inline ? "x^2 + y^2" : "E = mc^2"}
        className="min-h-16 resize-y font-mono text-xs"
      />
      {!props.value && (
        <div className="flex flex-wrap gap-1">
          {EXAMPLES.map((tex) => (
            <button
              key={tex}
              type="button"
              className="rounded border border-border px-1.5 py-0.5 hover:bg-muted"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => props.onChange({ target: { value: tex } } as ChangeEvent<HTMLTextAreaElement>)}
            >
              <Tex tex={tex} />
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground">TeX, as in LaTeX. {inline ? "Esc undoes." : "Shift+Enter for a new line."}</span>
        <Button type="button" size="sm" className="ml-auto h-7" onClick={onSubmit}>
          Done
        </Button>
      </div>
    </div>
  );
};

const texOf = (element: TEquationElement) => (typeof element.texExpression === "string" ? element.texExpression : "");

/** The equation and, while writing, the popover that edits it; empty ones open straight away. */
const useEquationEditing = (element: TEquationElement) => {
  const readOnly = useReadOnly();
  const selected = useSelected();
  const [open, setOpen] = useState(() => !readOnly && selected && texOf(element) === "");
  return { readOnly, open: open && !readOnly, setOpen };
};

const EditPopover = ({
  open,
  setOpen,
  inline,
  children,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  inline: boolean;
  children: ReactNode;
}) => {
  const editor = useEditorRef();
  return (
    <Popover open={open} onOpenChange={setOpen} modal={false}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        className="w-96 p-2"
        align={inline ? "start" : "center"}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          editor.tf.focus();
        }}
      >
        {open && <EquationEditor inline={inline} onClose={() => setOpen(false)} />}
      </PopoverContent>
    </Popover>
  );
};

/** A displayed equation: centred on its own line, a click away from its source. */
export const EquationElement = (props: PlateElementProps) => {
  const element = props.element as TEquationElement;
  const tex = texOf(element);
  const { readOnly, open, setOpen } = useEquationEditing(element);
  const selected = useSelected();
  return (
    <PlateElement {...props} className="my-2">
      <div contentEditable={false}>
        <EditPopover open={open} setOpen={setOpen} inline={false}>
          <div
            role={readOnly ? undefined : "button"}
            title={readOnly ? tex : "Edit the equation"}
            onClick={() => !readOnly && setOpen(true)}
            className={cn(
              "overflow-x-auto rounded-md px-3 py-1 text-center",
              !readOnly && "cursor-pointer hover:bg-muted/60",
              !readOnly && (selected || open) && "ring-1 ring-ring",
            )}
          >
            {tex ? (
              <Tex tex={tex} display />
            ) : (
              <span className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground">
                <Sigma className="size-4" /> Add an equation
              </span>
            )}
          </div>
        </EditPopover>
      </div>
      {props.children}
    </PlateElement>
  );
};

/** An equation in a sentence. */
export const InlineEquationElement = (props: PlateElementProps) => {
  const element = props.element as TEquationElement;
  const tex = texOf(element);
  const { readOnly, open, setOpen } = useEquationEditing(element);
  const selected = useSelected();
  return (
    <PlateElement {...props} as="span" className="inline">
      <span contentEditable={false}>
        <EditPopover open={open} setOpen={setOpen} inline>
          <span
            role={readOnly ? undefined : "button"}
            title={readOnly ? tex : "Edit the equation"}
            onClick={() => !readOnly && setOpen(true)}
            className={cn(
              "mx-0.5 rounded-sm px-0.5",
              !readOnly && "cursor-pointer hover:bg-muted/60",
              !readOnly && (selected || open) && "ring-1 ring-ring",
            )}
          >
            {tex ? (
              <Tex tex={tex} />
            ) : (
              <span className="text-muted-foreground">
                <Radical className="inline size-3.5" /> equation
              </span>
            )}
          </span>
        </EditPopover>
      </span>
      {props.children}
    </PlateElement>
  );
};

/** Both equation nodes, drawn by the app; `$…$` and `$$` typed become them while writing. */
export const mathPlugins = [
  EquationPlugin.configure({
    node: { component: EquationElement },
    inputRules: [MathRules.markdown({ on: "break", variant: "$$" })],
  }),
  InlineEquationPlugin.configure({
    node: { component: InlineEquationElement },
    inputRules: [MathRules.markdown({ variant: "$" })],
  }),
];

export { insertEquation, insertInlineEquation };
