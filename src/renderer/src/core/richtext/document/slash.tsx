import { type TComboboxInputElement } from "platejs";
import { PlateElement, type PlateEditor, type PlateElementProps } from "platejs/react";
import { useMemo } from "react";
import { type BlockCommand, ALL_COMMANDS } from "./commands";
import { type ComboboxItem, InlineCombobox } from "./combobox";

const asItems = (editor: PlateEditor, commands: readonly BlockCommand[]): ComboboxItem[] =>
  commands.map((command) => ({
    id: command.id,
    label: command.label,
    group: command.group,
    icon: command.icon,
    keywords: command.keywords,
    onSelect: () => command.run(editor),
  }));

/** "/" in the text: every block the document can have, by name. `extra` adds a host's own (a reagent table, later). */
export const createSlashInputElement = (extra: readonly BlockCommand[] = []) =>
  function SlashInputElement(props: PlateElementProps<TComboboxInputElement>) {
    const { editor, element } = props;
    const items = useMemo(() => asItems(editor, [...ALL_COMMANDS, ...extra]), [editor]);
    return (
      <PlateElement {...props} as="span">
        <InlineCombobox element={element} trigger="/" items={items} empty="No such block" />
        {props.children}
      </PlateElement>
    );
  };
