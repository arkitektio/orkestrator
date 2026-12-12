import { createTriggerPlugin, type ComboboxItem, InlineCombobox } from "@/core/richtext/document/DocumentEditor";
import { CircleHelp, Plus } from "lucide-react";
import type { TElement } from "platejs";
import { createPlatePlugin, PlateElement, type PlateEditor, type PlateElementProps } from "platejs/react";
import { createContext, useContext, useMemo, useState } from "react";
import { type ParameterFragment, ParameterType } from "../../api/graphql";
import { DECLARATION_TYPES, type DeclarationRow } from "../../forms/entity/ParameterDeclarations";
import { attributeText, keyOf } from "../entity/parameterKeys";
import type { Glyph } from "../entity/reagentIcons";
import { insertMentionNode, keysMentioned, MentionChip, type MentionHost, removeMentions, renameMentionsOf } from "./mentionChip";

/**
 * Values noted at each event, named in the steps: "incubate at #temperature
 * for #duration". A mention is an inline node naming one of the protocol's
 * parameters by its key (`{type: "parameter", parameter}`). Typing "#" lists
 * them; a new word declares one of that name, and its chip opens to say what
 * sort of value it is. At an event the chip shows what was noted.
 */
export const PARAMETER_MENTION = "parameter";
export type TParameterMention = TElement & { parameter: string };

/** What a mention shows of its value: what sort it is, and at an event what was noted. */
export type MentionedParameter = { key: string; sentence: string; icon: Glyph; value?: string };

export type ParameterMentionHost = MentionHost<MentionedParameter, string>;

const ParameterMentionContext = createContext<ParameterMentionHost>({ items: new Map() });
export const ParameterMentionProvider = ParameterMentionContext.Provider;

const SORT: Record<string, string> = {
  [ParameterType.Float]: "a number",
  [ParameterType.Int]: "a whole number",
  [ParameterType.String]: "text",
  [ParameterType.Bool]: "yes or no",
  [ParameterType.Date]: "a date",
};

/** "a number in °C", "one of WT, HET, KO". */
export const parameterSentence = (spec: {
  type: ParameterType;
  unit?: string | null;
  choices?: readonly { value: string; label?: string | null }[] | null;
}): string => {
  if (spec.type === ParameterType.Choice) {
    const choices = (spec.choices ?? []).map((c) => c.label?.trim() || c.value.trim()).filter(Boolean);
    return choices.length ? `one of ${choices.join(", ")}` : "one of a few choices";
  }
  const sort = SORT[spec.type] ?? "a value";
  return spec.unit?.trim() && (spec.type === ParameterType.Float || spec.type === ParameterType.Int) ? `${sort} in ${spec.unit.trim()}` : sort;
};

const iconOf = (type: ParameterType): Glyph => DECLARATION_TYPES.find((choice) => choice.value === type)?.icon ?? CircleHelp;

/** The values a form declares, for mentions, by the key they are saved as. */
export const mentionedFromDeclarations = (rows: readonly DeclarationRow[]): Map<string, MentionedParameter> =>
  new Map(
    rows
      .filter((row) => keyOf(row.key))
      .map((row) => [keyOf(row.key), { key: keyOf(row.key), sentence: parameterSentence(row), icon: iconOf(row.type) }]),
  );

/** The values a saved protocol (or the version an event followed) declares, and at an event what was noted. */
export const mentionedFromParameters = (specs: readonly ParameterFragment[], values?: unknown): Map<string, MentionedParameter> =>
  new Map(
    specs.map((spec) => {
      const noted = values ? attributeText(spec, (values as Record<string, unknown>)[spec.key]) : "";
      return [spec.key, { key: spec.key, sentence: parameterSentence(spec), icon: iconOf(spec.type), value: noted || undefined }];
    }),
  );

/** The parameter keys a document names. */
export const mentionedParameterKeys = (nodes: readonly unknown[]): Set<string> => keysMentioned(nodes, PARAMETER_MENTION, "parameter");

/** Point every mention of `from` at `to`: a value renamed keeps its mentions. */
export const renameParameterMentions = (editor: PlateEditor, from: string, to: string) => renameMentionsOf(editor, PARAMETER_MENTION, "parameter", from, to);

/** Take a value's mentions out of the text. */
export const removeParameterMentions = (editor: PlateEditor, key: string) => removeMentions(editor, PARAMETER_MENTION, "parameter", key);

const insertMention = (editor: PlateEditor, parameter: string, focus = true) => insertMentionNode(editor, { type: PARAMETER_MENTION, parameter }, { focus });

const ParameterChip = (props: PlateElementProps<TParameterMention>) => {
  const host = useContext(ParameterMentionContext);
  const parameter = host.items.get(props.element.parameter);
  return (
    <PlateElement {...props} as="span" className="inline">
      <MentionChip
        editor={props.editor}
        itemKey={props.element.parameter}
        prefix="#"
        icon={parameter?.icon ?? CircleHelp}
        title={parameter ? `#${parameter.key}: ${parameter.sentence}, noted at each event` : `#${props.element.parameter} is not one of the values noted`}
        missing={!parameter}
        // At an event the text reads as what was noted: "dilute 1:1000", not "dilute #primary_dilution".
        plain={!host.add && !!parameter?.value}
        label={!host.add && parameter?.value ? parameter.value : undefined}
        extra={host.add && parameter?.value ? <span className="font-normal text-muted-foreground">· {parameter.value}</span> : undefined}
        host={host}
      />
      {props.children}
    </PlateElement>
  );
};

const ParameterInput = (props: PlateElementProps) => {
  const { editor, element } = props;
  const host = useContext(ParameterMentionContext);
  const [query, setQuery] = useState("");
  const writing = !!host.add;

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows: ComboboxItem[] = [...host.items.values()]
      .filter((parameter) => !q || parameter.key.toLowerCase().includes(q))
      .map((parameter) => ({
        id: `parameter:${parameter.key}`,
        label: `#${parameter.key}`,
        description: parameter.sentence,
        group: "Noted at each event",
        icon: parameter.icon,
        onSelect: () => insertMention(editor, parameter.key),
      }));
    const key = keyOf(query);
    if (writing && key && ![...host.items.keys()].some((other) => other.toLowerCase() === key.toLowerCase())) {
      rows.push({
        id: "new",
        label: `#${key}`,
        description: "A new value to note: say what sort next",
        group: "New value",
        icon: Plus,
        takesFocus: true,
        onSelect: () => {
          const made = host.add?.(query);
          if (made) insertMention(editor, made, false);
        },
      });
    }
    return rows;
  }, [query, host, writing, editor]);

  return (
    <PlateElement {...props} as="span">
      <InlineCombobox
        element={element}
        trigger="#"
        items={items}
        filter={false}
        onQueryChange={setQuery}
        empty={writing ? "Type a name: temperature, duration" : "No such value"}
      />
      {props.children}
    </PlateElement>
  );
};

/** A value named in the text: drawn the same written or read. */
export const ParameterMentionPlugin = createPlatePlugin({
  key: PARAMETER_MENTION,
  node: { isElement: true, isInline: true, isVoid: true, component: ParameterChip },
});

/** "#" after a space: name a value noted at each event, or declare one. At a line's start "# " stays a heading. */
export const ParameterTriggerPlugin = createTriggerPlugin({ key: "parameter_trigger", inputKey: "parameter_input", trigger: "#", Input: ParameterInput, afterSpaceOnly: true });
