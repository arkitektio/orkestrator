import { type TriggerComboboxPluginOptions, withTriggerCombobox } from "@platejs/combobox";
import type { PluginConfig } from "platejs";
import { createPlatePlugin, createTPlatePlugin, type PlateElementProps } from "platejs/react";
import type { ReactNode } from "react";

/**
 * A character that opens a menu in the text, as "/" does for blocks: typed at
 * the start of a line or after a space, it becomes a small input (`inputKey`,
 * drawn by `Input`, usually an `InlineCombobox`) holding what is typed after it.
 * A host uses it for its own inline things: mikro's "@" names a participant.
 */
export const createTriggerPlugin = ({ key, inputKey, trigger, Input }: { key: string; inputKey: string; trigger: string; Input: (props: PlateElementProps) => ReactNode }) => {
  const InputPlugin = createPlatePlugin({
    key: inputKey,
    editOnly: true,
    node: { isElement: true, isInline: true, isVoid: true, component: Input },
  });
  return createTPlatePlugin<PluginConfig<string, TriggerComboboxPluginOptions>>({
    key,
    editOnly: true,
    options: {
      trigger,
      triggerPreviousCharPattern: /^\s?$/,
      createComboboxInput: () => ({ type: inputKey, children: [{ text: "" }] }),
    },
    plugins: [InputPlugin],
  }).overrideEditor(withTriggerCombobox as never);
};
