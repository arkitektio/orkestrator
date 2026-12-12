import { MikroEntity } from "@/core/linkers";
import { createTriggerPlugin, type ComboboxItem, InlineCombobox } from "@/core/richtext/document/DocumentEditor";
import { useDebounce } from "@uidotdev/usehooks";
import { CircleHelp, FlaskConical, PackagePlus, Tags, Users } from "lucide-react";
import type { TElement } from "platejs";
import { createPlatePlugin, PlateElement, type PlateEditor, type PlateElementProps } from "platejs/react";
import { createContext, Fragment, useContext, useMemo, useState } from "react";
import { KindCategory, type ParameterFragment, type ProtocolRoleFragment, RoleDirection, useKindsTaggedQuery, useRoleMentionOptionsQuery } from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import { kindIcon } from "../entity/kindIcons";
import type { Glyph } from "../entity/reagentIcons";
import { keyOf } from "../entity/parameterKeys";
import { insertMentionNode, keysMentioned, MentionChip, type MentionHost, removeMentions, renameMentionsOf } from "./mentionChip";
import { formatParameters } from "../entity/entityFacts";
import { parameterSentence } from "./parameterMentions";
import { participantIcon, participantSentence, roleKeyOf } from "./participants";
import { type KindRef, kindRefOf, type RoleRow } from "./protocolForm";

/**
 * Participants named in a protocol's steps: "First take the @mouse, then add
 * the @antibody". A mention is an inline node naming a role by its key
 * (`{type: "role", role}`); the protocol declares the role, the text only
 * points at it. Typing "@" lists the protocol's participants; a new word makes
 * a participant of that name right there (or one taking a kind or a tag
 * found for it), and its chip opens to say what it takes.
 */
export const ROLE_MENTION = "role";
export type TRoleMention = TElement & { role: string };

/** What a mention shows of its participant: what it takes, and at an event who it was. */
/** `who`: at an event, the entities that filled it; the chip then names them instead of the role. */
export type MentionedRole = {
  key: string;
  sentence: string;
  icon: Glyph;
  /** In, through or out: how it takes part. */
  direction?: RoleDirection;
  /** What is noted of it at each event (a saved protocol's roles only). */
  parameters?: readonly ParameterFragment[];
  /** At an event: who filled it, and what was noted of each. */
  who?: readonly { id: string; name: string; parameters?: unknown }[];
};

/**
 * The three ways a participant takes part, in the order an event reads: what
 * goes IN (used up), what it goes THROUGH (done to, carries on), what comes OUT
 * (made). The "@" menu groups by them and a new word can start as any of them.
 */
export const PARTICIPATION: readonly { direction: RoleDirection; group: string; word: string; hint: string; icon: Glyph }[] = [
  { direction: RoleDirection.In, group: "In · used up", word: "goes in", hint: "taken in or used up", icon: FlaskConical },
  { direction: RoleDirection.Through, group: "Through · done to", word: "goes through", hint: "done to, and it carries on", icon: Users },
  { direction: RoleDirection.Out, group: "Out · made", word: "comes out", hint: "made by the event", icon: PackagePlus },
];
const participation = (direction?: RoleDirection) => PARTICIPATION.find((way) => way.direction === direction) ?? PARTICIPATION[1]!;

/** A participant to be made from "@": the word typed, or kinds or a tag it admits. */
export type ParticipantDraft = {
  key?: string;
  kinds?: KindRef[];
  tags?: string[];
  category?: KindCategory;
  /** How it takes part, when the menu row said so; else guessed from what it takes. */
  direction?: RoleDirection;
  /** The add-participant dialog only: a kind to make first. */
  newKind?: string;
};

export type RoleMentionHost = MentionHost<MentionedRole, ParticipantDraft>;

const RoleMentionContext = createContext<RoleMentionHost>({ items: new Map() });
export const RoleMentionProvider = RoleMentionContext.Provider;

/** The participants of a form, for mentions, by the key they are saved as. */
export const mentionedFromRows = (rows: readonly RoleRow[]): Map<string, MentionedRole> =>
  new Map(
    rows
      .filter((row) => keyOf(row.key))
      .map((row) => [keyOf(row.key), { key: keyOf(row.key), sentence: participantSentence(row), icon: participantIcon(row), direction: row.direction }]),
  );

/** The participants of a saved protocol (or the version an event followed), and at an event who filled each. */
export const mentionedFromProtocol = (
  roles: readonly ProtocolRoleFragment[],
  participants?: readonly { role: string; parameters?: unknown; entity?: { id: string; name: string } | null }[],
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
      const who = participants?.filter((p) => p.role === role.key && p.entity).map((p) => ({ id: p.entity!.id, name: p.entity!.name, parameters: p.parameters }));
      return [role.key, { key: role.key, sentence: participantSentence(row), icon: participantIcon(row), direction: role.direction, parameters: role.parameters, who }];
    }),
  );

/** The participant keys a document names. */
export const mentionedKeys = (nodes: readonly unknown[]): Set<string> => keysMentioned(nodes, ROLE_MENTION, "role");

/** Point every mention of `from` at `to`: a participant renamed keeps its mentions. */
export const renameMentions = (editor: PlateEditor, from: string, to: string) => renameMentionsOf(editor, ROLE_MENTION, "role", from, to);

/** Take a participant's mentions out of the text. */
export const removeRoleMentions = (editor: PlateEditor, key: string) => removeMentions(editor, ROLE_MENTION, "role", key);

const insertMention = (editor: PlateEditor, role: string, focus = true) => insertMentionNode(editor, { type: ROLE_MENTION, role }, { focus });

/**
 * A participant on hover, read: how it takes part and what it takes, what is
 * noted of it at each event, and at an event who it was with what was noted.
 */
const RolePeek = ({ role }: { role: MentionedRole }) => {
  const way = participation(role.direction);
  const Icon = role.icon;
  const parameters = role.parameters ?? [];
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <span className="font-medium">@{role.key}</span>
        <span className="ml-auto text-xs text-muted-foreground">{way.word}</span>
      </div>
      <div className="text-xs text-muted-foreground">
        {role.sentence}, {way.hint}
      </div>
      {role.who && role.who.length > 0 && (
        <ul className="grid gap-1 border-t pt-2 text-xs">
          {role.who.map((entity) => {
            const noted = formatParameters(entity.parameters, parameters);
            return (
              <li key={entity.id} className="min-w-0">
                <MikroEntity.DetailLink object={{ id: entity.id }} className="font-medium hover:underline">
                  {entity.name}
                </MikroEntity.DetailLink>
                {noted && <span className="text-muted-foreground"> · {noted}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {parameters.length > 0 && (
        <div className="grid gap-1 border-t pt-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Noted each time</span>
          <ul className="grid gap-1 text-xs">
            {parameters.map((spec) => (
              <li key={spec.key} className="min-w-0">
                <span className="font-medium">{spec.label ?? spec.key}</span>
                <span className="text-muted-foreground"> · {parameterSentence(spec)}</span>
                {spec.description && <div className="text-muted-foreground">{spec.description}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const RoleChip = (props: PlateElementProps<TRoleMention>) => {
  const host = useContext(RoleMentionContext);
  const role = host.items.get(props.element.role);
  return (
    <PlateElement {...props} as="span" className="inline">
      <MentionChip
        editor={props.editor}
        itemKey={props.element.role}
        prefix="@"
        icon={role?.icon ?? CircleHelp}
        title={role ? `@${role.key} ${participation(role.direction).word}: ${role.sentence}` : `@${props.element.role} is not one of the participants`}
        missing={!role}
        // At an event the text reads as what happened: "inject Mouse 7", not "inject @subject".
        label={
          role?.who && role.who.length > 0
            ? role.who.map((entity, index) => (
                <Fragment key={entity.id}>
                  {index > 0 && ", "}
                  <MikroEntity.DetailLink object={{ id: entity.id }} className="hover:underline">
                    {entity.name}
                  </MikroEntity.DetailLink>
                </Fragment>
              ))
            : undefined
        }
        peek={role && <RolePeek role={role} />}
        plain={!host.Edit && !!role?.who?.length}
        host={host}
      />
      {props.children}
    </PlateElement>
  );
};

const RoleInput = (props: PlateElementProps) => {
  const { editor, element } = props;
  const host = useContext(RoleMentionContext);
  const [query, setQuery] = useState("");
  const search = useDebounce(query.trim(), 200);
  const writing = !!host.add;
  const { data, loading } = useRoleMentionOptionsQuery({ variables: { search }, skip: !writing || search.length < 1 });
  const topTag = data?.kindTags[0]?.tag;
  const { data: tagged } = useKindsTaggedQuery({ variables: { tag: topTag ?? "" }, skip: !writing || !topTag });

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const make = (draft: ParticipantDraft) => {
      const key = host.add?.(draft);
      if (key) insertMention(editor, key, false);
    };
    // The protocol's participants, grouped by how they take part: in, through, out.
    const matching = [...host.items.values()].filter((role) => !q || role.key.toLowerCase().includes(q) || role.sentence.toLowerCase().includes(q));
    const rows: ComboboxItem[] = PARTICIPATION.flatMap((way) =>
      matching
        .filter((role) => participation(role.direction) === way)
        .map((role) => ({ id: `role:${role.key}`, label: `@${role.key}`, description: role.sentence, group: way.group, icon: role.icon, onSelect: () => insertMention(editor, role.key) })),
    );
    if (!writing || !q) return rows;

    // The word typed, as a participant of its own, one row for each way it can take part:
    // "through" first, so Enter makes the plain case (the mouse, the slice).
    const key = roleKeyOf(query);
    if (key && ![...host.items.keys()].some((other) => other.toLowerCase() === key)) {
      for (const way of [PARTICIPATION[1]!, PARTICIPATION[0]!, PARTICIPATION[2]!]) {
        rows.push({
          id: `new:${way.direction}`,
          label: `@${key} ${way.word}`,
          description: `A new participant, ${way.hint}: say what it takes next`,
          group: "New participant",
          icon: way.icon,
          takesFocus: true,
          onSelect: () => make({ key: query, direction: way.direction }),
        });
      }
    }
    for (const { tag, kinds } of data?.kindTags ?? []) {
      rows.push({ id: `tag:${tag}`, label: `Any ${tag}`, description: `${kinds} kind${kinds === 1 ? "" : "s"} tagged ${tag}`, group: "A participant taking", icon: Tags, takesFocus: true, onSelect: () => make({ tags: [tag] }) });
    }
    const seen = new Set<string>();
    for (const kind of data?.entityKinds ?? []) {
      seen.add(kind.id);
      rows.push({
        id: `kind:${kind.id}`,
        label: kind.label,
        description: kind.tags.length ? kind.tags.join(", ") : CATEGORY_LABEL[kind.category],
        group: "A participant taking",
        icon: kindIcon(kind),
        takesFocus: true,
        onSelect: () => make({ kinds: [kindRefOf(kind)], category: kind.category }),
      });
    }
    // The kinds filed under the best tag, though their names do not match: "anti-NeuN" for "antib".
    for (const kind of tagged?.entityKinds ?? []) {
      if (seen.has(kind.id)) continue;
      rows.push({ id: `kind:${kind.id}`, label: kind.label, group: `Tagged ${topTag}`, icon: kindIcon({ ...kind, category: KindCategory.Reagent }), takesFocus: true, onSelect: () => make({ kinds: [kindRefOf(kind)], category: KindCategory.Reagent }) });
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
        empty={writing ? "Type a name for a new participant" : "No such participant"}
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
