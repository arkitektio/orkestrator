import { fromText, isEmpty, type RichNode } from "@/core/richtext/nodes";
import { DocumentEditor, DocumentView, IMAGE_COMMAND, useDocumentEditor } from "@/core/richtext/document/DocumentEditor";
import { markTitle, titleOf, TITLED, titlePlugins, withTitle } from "@/core/richtext/document/title";
import { cn } from "@/core/util/utils";
import { Button } from "@/core/ui/button";
import { Pencil } from "lucide-react";
import type { Value } from "platejs";
import type { PlateEditor } from "platejs/react";
import { type ComponentType, type MutableRefObject, type ReactNode, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { DetailProtocolFragment, MediaStoreFragment } from "../../api/graphql";
import { editProtocolLink } from "../protocol/links";
import { type MentionedParameter, mentionedFromParameters, PARAMETER_MENTION, ParameterMentionPlugin, ParameterMentionProvider, ParameterTriggerPlugin } from "../protocol/parameterMentions";
import { type MentionedRole, mentionedFromProtocol, ROLE_MENTION, RoleMentionPlugin, RoleMentionProvider, RoleTriggerPlugin } from "../protocol/roleMentions";
import { protocolImageView, ProtocolMediaProvider, useProtocolImagePlugin } from "./ProtocolMedia";

/** What a protocol's document can have inserted beyond the kit's own blocks. */
const PROTOCOL_COMMANDS = [IMAGE_COMMAND];
const VIEW_PLUGINS = [protocolImageView, RoleMentionPlugin, ParameterMentionPlugin];
const NO_ROLES: ReadonlyMap<string, MentionedRole> = new Map();
const NO_PARAMETERS: ReadonlyMap<string, MentionedParameter> = new Map();

/**
 * A protocol's written steps, read. `media` is the stores its pictures name (a
 * version's, or the protocol's); `roles` the participants its "@" mentions name
 * (`mentionedFromProtocol`, with an event's participants to say who each was),
 * `parameters` the values its "#" mentions name (`mentionedFromParameters`,
 * with an event's values to say what was noted).
 */
export const ProcedureView = ({
  value,
  media,
  roles = NO_ROLES,
  parameters = NO_PARAMETERS,
  titled,
  className,
  onFillRole,
  FillParameter,
}: {
  value: RichNode[];
  media?: readonly MediaStoreFragment[] | null;
  roles?: ReadonlyMap<string, MentionedRole>;
  parameters?: ReadonlyMap<string, MentionedParameter>;
  /** It opens with its title (`documentOf` with a name): drawn as the page's heading. */
  titled?: boolean;
  className?: string;
  /** Filling the text in, as an event is recorded: a click on a participant, by its key. */
  onFillRole?: (key: string) => void;
  /** Filling in: what a value's chip opens to note it. */
  FillParameter?: ComponentType<{ itemKey: string }>;
}) => {
  const roleHost = useMemo(() => ({ items: roles, onFill: onFillRole, filling: !!onFillRole }), [roles, onFillRole]);
  const parameterHost = useMemo(() => ({ items: parameters, Edit: FillParameter, filling: !!FillParameter }), [parameters, FillParameter]);
  return (
    <RoleMentionProvider value={roleHost}>
      <ParameterMentionProvider value={parameterHost}>
        <ProtocolMediaProvider media={media}>
          <DocumentView value={value} plugins={VIEW_PLUGINS} className={cn(titled && TITLED, className)} />
        </ProtocolMediaProvider>
      </ParameterMentionProvider>
    </RoleMentionProvider>
  );
};

/** A chip in the text read as a word: a participant or a value by its key. */
const mentionWord = (element: RichNode): string | undefined => {
  const node = element as RichNode & { role?: string; parameter?: string };
  if (node.type === ROLE_MENTION) return node.role ?? "";
  if (node.type === PARAMETER_MENTION) return node.parameter ?? "";
  return undefined;
};

/** A protocol's name: the text of its document's title, its chips read as their keys. */
export const protocolNameOf = (value: readonly RichNode[]): string => titleOf(value, mentionWord);

/**
 * The stored document, or the plain description as one, or nothing. With
 * `title`, it opens with its title, the protocol's name being its first
 * block: `authoritative` for the protocol itself (its name now wins over a
 * title that no longer reads so: it was renamed elsewhere), not for a version
 * an event followed (its title is what it was called then).
 */
export function documentOf(source?: { document?: unknown; description?: string | null } | null): RichNode[] | undefined;
export function documentOf(source: { document?: unknown; description?: string | null } | null | undefined, title: { name: string; authoritative?: boolean }): RichNode[];
export function documentOf(source?: { document?: unknown; description?: string | null } | null, title?: { name: string; authoritative?: boolean }): RichNode[] | undefined {
  const body = Array.isArray(source?.document) && source.document.length ? (source.document as RichNode[]) : source?.description ? fromText(source.description) : undefined;
  return title ? withTitle(body, title.name, { authoritative: title.authoritative, inline: mentionWord }) : body;
}

/** Whether a titled document has steps under its title. */
export const hasSteps = (value: readonly RichNode[]) => !isEmpty(value.slice(1));

/** What to send: the document, its first block marked as the title. */
export const documentToSend = (editor: PlateEditor | null): RichNode[] => markTitle((editor?.children ?? []) as RichNode[]);

/**
 * A framed editor for written steps; `editorRef` holds it for the form that
 * submits. "/" for a block or a picture, "@" to name a participant, "#" a value
 * noted at each event (the form around it provides `RoleMentionProvider` and
 * `ParameterMentionProvider`); pictures can be pasted or dropped.
 */
export const ProcedureEditor = ({
  initial,
  media,
  editorRef,
  onValueChange,
  contentClassName = "min-h-48",
  titled,
  placeholder = "Type / for a block or a picture, @ for who takes part, # for what is noted: “Take the @mouse, keep it at #temperature …”",
}: {
  initial?: RichNode[];
  /** The protocol's pictures so far (`Protocol.media`). */
  media?: readonly MediaStoreFragment[] | null;
  editorRef: MutableRefObject<PlateEditor | null>;
  onValueChange?: (value: Value) => void;
  /** The writing area's classes: its height. */
  contentClassName?: string;
  /** Its first block is its title, the protocol's name: always there, always a heading. */
  titled?: boolean;
  placeholder?: string;
}) => {
  const images = useProtocolImagePlugin();
  const editor = useDocumentEditor(initial, {
    plugins: [images, RoleMentionPlugin, RoleTriggerPlugin, ParameterMentionPlugin, ParameterTriggerPlugin, ...(titled ? titlePlugins("Name it") : [])],
    commands: PROTOCOL_COMMANDS,
  });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor, editorRef]);
  return (
    <ProtocolMediaProvider media={media}>
      <DocumentEditor editor={editor} placeholder={placeholder} commands={PROTOCOL_COMMANDS} contentClassName={cn(titled && TITLED, contentClassName)} onValueChange={onValueChange} />
    </ProtocolMediaProvider>
  );
};

/**
 * A protocol as a document, across the page: a small line of where it is and
 * what it is (`head`), `meta`, then the document, which opens with its title
 * (the protocol's name). The protocol, its editor and a recorded event are
 * all drawn on one.
 */
export const ProtocolSheet = ({ head, meta, children }: { head?: ReactNode; meta?: ReactNode; children: ReactNode }) => (
  <article className="flex min-w-0 flex-col gap-2">
    {head && <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{head}</div>}
    {meta && <div className="text-sm text-muted-foreground">{meta}</div>}
    {/* Set apart from a head line or meta above it; with neither, the title starts the page. */}
    <div className={cn("flex min-w-0 flex-col gap-6", (head || meta) && "mt-4")}>{children}</div>
  </article>
);

/** The written procedure, read: its name as the title, its steps under it. Edited in the protocol editor; a save is a new version, recorded events keep theirs. */
export const ProtocolDocument = ({ protocol }: { protocol: DetailProtocolFragment }) => {
  const navigate = useNavigate();
  const document = useMemo(() => documentOf(protocol, { name: protocol.name, authoritative: true }), [protocol]);
  const roles = useMemo(() => mentionedFromProtocol(protocol.roles), [protocol.roles]);
  const parameters = useMemo(() => mentionedFromParameters(protocol.parameters), [protocol.parameters]);
  return (
    <>
      <ProcedureView value={document} media={protocol.media} roles={roles} parameters={parameters} titled className="text-[1.05rem] [&_li]:my-1" />
      {!hasSteps(document) && (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border px-6 py-8 text-sm text-muted-foreground">
          No written steps yet. Write them as you would in a notebook, naming who takes part with @ and what is noted with #: “First take the @mouse …”
          <Button size="sm" variant="outline" onClick={() => navigate(editProtocolLink(protocol.id))}>
            <Pencil className="mr-1 h-3 w-3" /> Write steps
          </Button>
        </div>
      )}
    </>
  );
};

/** `v2 · now v4`: which version a record followed, and whether the protocol moved on since. */
export const VersionNote = ({ followed, current }: { followed: number; current: number }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="rounded-full border border-border px-2 py-0.5 text-[0.7rem]">v{followed}</span>
    {followed !== current && <span className="text-xs text-muted-foreground">edited since: now v{current}</span>}
  </span>
);
