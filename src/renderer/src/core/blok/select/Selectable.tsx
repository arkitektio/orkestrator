import * as React from "react";

import { renderChildList, useElementEvents } from "@arkitektio/bsx/renderer/bloks/shared/index";
import {
  useAction,
  useBinding,
  useBlok,
  useBlokTree,
  useValue,
  type BlokComponentDefinition,
  type BlokRenderArgs,
} from "@arkitektio/bsx/renderer/runtime/index";
import { TableRow } from "@/core/ui/table";
import { cn } from "@/core/util/utils";

import { selectableSchema } from "./schema";
import { sameSelection, SelectablePartsContext } from "./selection";

type SelectableHandle = { selected: boolean; toggle: (() => void) | undefined; className: string | undefined };

/** Set around a `TableRow` alone, which draws the selection itself. */
const SelectableRowContext = React.createContext<SelectableHandle | null>(null);

const CONTROLS =
  "a,button,input,select,textarea,label,[contenteditable=true],[role=button],[role=checkbox],[role=switch],[role=slider],[role=combobox],[role=menuitem]";

/** The handlers of a selectable element. A control inside it keeps its own clicks and keys. */
const selectableProps = ({ selected, toggle }: SelectableHandle) => ({
  "data-state": selected ? "selected" : undefined,
  "aria-current": selected ? (true as const) : undefined,
  tabIndex: toggle ? 0 : undefined,
  onClick: toggle
    ? (event: React.MouseEvent<HTMLElement>) => {
        const target = event.target as Element;
        // A dialog's clicks reach here through React though it stands elsewhere.
        if (!event.currentTarget.contains(target)) return;
        const control = target.closest(CONTROLS);
        if (control && control !== event.currentTarget && event.currentTarget.contains(control)) return;
        toggle();
      }
    : undefined,
  onKeyDown: toggle
    ? (event: React.KeyboardEvent<HTMLElement>) => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        toggle();
      }
    : undefined,
});

export const SelectableRender = ({ component, buildChild }: BlokRenderArgs<typeof selectableSchema>) => {
  const blok = useBlok(component, selectableSchema);
  const value = useValue(blok.value);
  const parts = useValue(blok.parts) === true;
  const className = useValue(blok.className);
  const binding = useBinding(useValue(blok.bind));
  const { nodes } = useBlokTree();
  const children = renderChildList(component.children, buildChild);

  if (parts) return <SelectablePartsContext.Provider value={binding ?? null}>{children}</SelectablePartsContext.Provider>;

  const selected = sameSelection(value, binding?.value);
  const handle: SelectableHandle = {
    selected,
    toggle: binding && !binding.readOnly && value != null ? () => binding.setValue(selected ? null : value) : undefined,
    className,
  };

  const inside = (component.children ?? []).map((child) => nodes.get(typeof child === "string" ? child : child.id)?.component);
  if (inside.length > 0 && inside.every((name) => name === "TableRow")) {
    return <SelectableRowContext.Provider value={handle}>{children}</SelectableRowContext.Provider>;
  }
  return (
    <div
      {...selectableProps(handle)}
      className={cn(
        "min-w-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
        handle.toggle && "cursor-pointer",
        selected && "ring-2 ring-primary",
        className,
      )}
    >
      {children}
    </div>
  );
};

/** The base `TableRow`, drawn by `Original` unless a `Selectable` holds it. */
export const selectableRow = (Original: BlokComponentDefinition["render"]) => {
  const Row = (args: BlokRenderArgs) => {
    const handle = React.useContext(SelectableRowContext);
    return handle ? <SelectedRow {...args} handle={handle} /> : <Original {...args} />;
  };
  return Row;
};

const SelectedRow = ({ component, schema, buildChild, handle }: BlokRenderArgs & { handle: SelectableHandle }) => {
  const blok = useBlok(component, schema);
  const onClick = useAction(blok.onClick);
  const className = useValue(blok.className) as string | undefined;
  const events = useElementEvents(component, {
    onDoubleClick: blok.onDoubleClick,
    onPointerEnter: blok.onPointerEnter,
    onPointerLeave: blok.onPointerLeave,
  });
  const selecting = selectableProps(handle);
  return (
    <TableRow
      {...events}
      {...selecting}
      onClick={(event) => {
        selecting.onClick?.(event);
        onClick?.();
      }}
      className={cn((handle.toggle || onClick) && "cursor-pointer", className, handle.className)}
    >
      {/* A table inside the row has rows of its own. */}
      <SelectableRowContext.Provider value={null}>{renderChildList(component.children, buildChild)}</SelectableRowContext.Provider>
    </TableRow>
  );
};
