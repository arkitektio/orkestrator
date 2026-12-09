import { createTriggerPlugin, type ComboboxItem, InlineCombobox } from "@/core/richtext/document/DocumentEditor";
import { cn } from "@/core/util/utils";
import { useDebounce } from "@uidotdev/usehooks";
import { CircleHelp, Plus, Tags } from "lucide-react";
import type { Point, TElement } from "platejs";
import { createPlatePlugin, PlateElement, type PlateEditor, type PlateElementProps } from "platejs/react";
import { createContext, useContext, useMemo, useState } from "react";
import { KindCategory, type ProtocolRoleFragment, useKindsTaggedQuery, useRoleMentionOptionsQuery } from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import { kindIcon } from "../entity/kindIcons";
import type { Glyph } from "../entity/reagentIcons";
import { participantIcon, participantSentence } from "./participants";
import type { KindRef, RoleRow } from "./protocolForm";

/**
 * Participants named in a protocol's steps: "First take the @mouse, then add
 * the @antibody". A mention is an inline node naming a role by its key
 * (`{type: "role", role}`); the protocol declares the role, the text only
 * points at it. Typing "@" in the editor searches the protocol's participants,
 * kinds and kind tags; picking a kind or a tag opens the participant wizard,
 * and the new participant is named where the "@" was.
 */
export const ROLE_MENTION = "role";
export type TRoleMention = TElement & { role: string };

/** What a mention shows of its participant: what it takes, and at an event who it was. */
export type MentionedRole = { key: string; sentence: string; icon: Glyph; who?: readonly string[] };

/** A participant to be made from a pick: kinds or a tag it admits, or a kind to make first. */
export type ParticipantDraft = {
  kinds?: KindRef[];
  tags?: string[];
  category?: KindCategory;
  newKind?: string;
};

type RoleMentionHost = {
  roles: ReadonlyMap<string, MentionedRole>;
  /** Writing: open the participant wizard for `draft`; `onAdded` gets the new participant's key. */
  propose?: (draft: ParticipantDraft, onAdded: (key: string) => void) => void;
};

const RoleMentionContext = createContext<RoleMentionHost>({ roles: new Map() });
export const RoleMentionProvider = RoleMentionContext.Provider;

/** The participants of a form, for mentions. */
export const mentionedFromRows = (rows: readonly RoleRow[]): Map<string, MentionedRole> =>
  new Map(rows.filter((row) => row.key).map((row) => [row.key, { key: row.key, sentence: participantSentence(row), icon: participantIcon(row) }]));

/** The participants of a saved protocol (or the version an event followed), and at an event who filled each. */
export const mentionedFromProtocol = (
  roles: readonly ProtocolRoleFragment[],
  participants?: readonly { role: string; entity?: { name: string } | null }[],
): Map<string, MentionedRole> =>
  new Map(
    roles.map((role) => {
      const row = {
        kinds: role.kinds,
        tags: role.tags,
        category: role.categories[0] ?? ("ANY" as const),
        direction: role.direction,
        min: String(role.min),
        max: role.max == null ? "" : String(role.max),
      };
      const who = participants?.filter((p) => p.role === role.key && p.entity).map((p) => p.entity!.name);
      return [role.key, { key: role.key, sentence: participantSentence(row), icon: participantIcon(row), who }];
    }),
  );

/** The participant keys a document names. */
export const mentionedKeys = (nodes: readonly unknown[]): Set<string> => {
  const found = new Set<string>();
  const walk = (list: readonly unknown[]) => {
    for (const node of list) {
      if (!node || typeof node !== "object") continue;
      const element = node as { type?: string; role?: string; children?: unknown[] };
      if (element.type === ROLE_MENTION && element.role) found.add(element.role);
      if (Array.isArray(element.children)) walk(element.children);
    }
  };
  walk(nodes);
  return found;
};

/** Point every mention of `from` at `to`: a participant renamed keeps its mentions. */
export const renameMentions = (editor: PlateEditor, from: string, to: string) =>
  editor.tf.setNodes<TRoleMention>({ role: to }, { at: [], match: (n) => (n as TRoleMention).type === ROLE_MENTION && (n as TRoleMention).role === from });

const insertMention = (editor: PlateEditor, role: string, at?: Point) => {
  if (at) editor.tf.select(at);
  editor.tf.insertNodes([{ type: ROLE_MENTION, role, children: [{ text: "" }] } as TRoleMention, { text: " " }], { select: true });
  editor.tf.focus();
};

const RoleChip = (props: PlateElementProps<TRoleMention>) => {
  const { roles } = useContext(RoleMentionContext);
  const role = roles.get(props.element.role);
  const Icon = role?.icon ?? CircleHelp;
  return (
    <PlateElement {...props} as="span" className="inline">
      <span
        contentEditable={false}
        title={role ? `@${role.key}: ${role.sentence}` : `@${props.element.role} is not one of the participants`}
        className={cn(
          "mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 align-baseline text-[0.92em] font-medium",
          role ? "border-primary/30 bg-primary/10" : "border-destructive/40 bg-destructive/10 text-destructive",
        )}
      >
        <Icon className="size-3.5 shrink-0" />@{props.element.role}
        {role?.who && role.who.length > 0 && <span className="font-normal text-muted-foreground">· {role.who.join(", ")}</span>}
      </span>
      {props.children}
    </PlateElement>
  );
};

const RoleInput = (props: PlateElementProps) => {
  const { editor, element } = props;
  const host = useContext(RoleMentionContext);
  const [query, setQuery] = useState("");
  const search = useDebounce(query.trim(), 200);
  const writing = !!host.propose;
  const { data, loading } = useRoleMentionOptionsQuery({ variables: { search }, skip: !writing || search.length < 1 });
  const topTag = data?.kindTags[0]?.tag;
  const { data: tagged } = useKindsTaggedQuery({ variables: { tag: topTag ?? "" }, skip: !writing || !topTag });

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const propose = (draft: ParticipantDraft) => {
      const at = editor.selection ? editor.api.pointRef(editor.selection.anchor) : null;
      host.propose?.(draft, (key) => insertMention(editor, key, at?.unref() ?? undefined));
    };
    const rows: ComboboxItem[] = [...host.roles.values()]
      .filter((role) => !q || role.key.toLowerCase().includes(q) || role.sentence.toLowerCase().includes(q))
      .map((role) => ({ id: `role:${role.key}`, label: `@${role.key}`, description: role.sentence, group: "In this protocol", icon: role.icon, onSelect: () => insertMention(editor, role.key) }));
    if (!writing || !q) return rows;

    for (const { tag, kinds } of data?.kindTags ?? []) {
      rows.push({ id: `tag:${tag}`, label: `Any ${tag}`, description: `${kinds} kind${kinds === 1 ? "" : "s"} tagged ${tag}`, group: "Tags", icon: Tags, onSelect: () => propose({ tags: [tag] }) });
    }
    const seen = new Set<string>();
    const kinds = [...(data?.entityKinds ?? [])];
    for (const kind of kinds) {
      seen.add(kind.id);
      rows.push({
        id: `kind:${kind.id}`,
        label: kind.label,
        description: kind.tags.length ? kind.tags.join(", ") : undefined,
        group: CATEGORY_LABEL[kind.category],
        icon: kindIcon(kind),
        onSelect: () => propose({ kinds: [kind], category: kind.category }),
      });
    }
    // The kinds filed under the best tag, though their names do not match: "anti-NeuN" for "antib".
    for (const kind of tagged?.entityKinds ?? []) {
      if (seen.has(kind.id)) continue;
      rows.push({ id: `kind:${kind.id}`, label: kind.label, group: `Tagged ${topTag}`, icon: kindIcon({ ...kind, category: KindCategory.Reagent }), onSelect: () => propose({ kinds: [kind], category: KindCategory.Reagent }) });
    }
    if (!kinds.some((kind) => kind.label.toLowerCase() === q)) {
      const label = query.trim();
      rows.push({ id: "new", label: `New kind “${label}”`, group: "New", icon: Plus, onSelect: () => propose({ newKind: label }) });
    }
    return rows;
  }, [query, host, data, tagged, topTag, writing, editor]);

  return (
    <PlateElement {...props} as="span">
      <InlineCombobox
        element={element}
        trigger="@"
        items={items}
        filter={false}
        onQueryChange={setQuery}
        loading={loading}
        empty={writing ? "Type to find a kind or a tag" : "No such participant"}
      />
      {props.children}
    </PlateElement>
  );
};

/** A participant named in the text: drawn the same written or read. */
export const RoleMentionPlugin = createPlatePlugin({
  key: ROLE_MENTION,
  node: { isElement: true, isInline: true, isVoid: true, component: RoleChip },
});

/** "@" in the text: name a participant, or make one. */
export const RoleTriggerPlugin = createTriggerPlugin({ key: "role_trigger", inputKey: "role_input", trigger: "@", Input: RoleInput });
