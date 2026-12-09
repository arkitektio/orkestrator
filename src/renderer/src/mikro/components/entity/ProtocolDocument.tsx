import { fromText, isEmpty, type RichNode } from "@/core/richtext/nodes";
import { DocumentEditor, DocumentView, IMAGE_COMMAND, useDocumentEditor } from "@/core/richtext/document/DocumentEditor";
import { Button } from "@/core/ui/button";
import { Pencil } from "lucide-react";
import { Panel } from "../knowledge/parts";
import type { Value } from "platejs";
import type { PlateEditor } from "platejs/react";
import { type MutableRefObject, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { DetailProtocolFragment, MediaStoreFragment } from "../../api/graphql";
import { editProtocolLink } from "../protocol/links";
import { type MentionedParameter, mentionedFromParameters, ParameterMentionPlugin, ParameterMentionProvider, ParameterTriggerPlugin } from "../protocol/parameterMentions";
import { type MentionedRole, mentionedFromProtocol, RoleMentionPlugin, RoleMentionProvider, RoleTriggerPlugin } from "../protocol/roleMentions";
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
  className,
}: {
  value: RichNode[];
  media?: readonly MediaStoreFragment[] | null;
  roles?: ReadonlyMap<string, MentionedRole>;
  parameters?: ReadonlyMap<string, MentionedParameter>;
  className?: string;
}) => {
  const roleHost = useMemo(() => ({ items: roles }), [roles]);
  const parameterHost = useMemo(() => ({ items: parameters }), [parameters]);
  return (
    <RoleMentionProvider value={roleHost}>
      <ParameterMentionProvider value={parameterHost}>
        <ProtocolMediaProvider media={media}>
          <DocumentView value={value} plugins={VIEW_PLUGINS} className={className} />
        </ProtocolMediaProvider>
      </ParameterMentionProvider>
    </RoleMentionProvider>
  );
};

/** The stored document, or the plain description as one, or nothing. */
export const documentOf = (protocol?: { document?: unknown; description?: string | null } | null): RichNode[] | undefined => {
  if (Array.isArray(protocol?.document) && protocol.document.length) return protocol.document as RichNode[];
  return protocol?.description ? fromText(protocol.description) : undefined;
};

/** What to send: null for an empty document. */
export const documentToSend = (editor: PlateEditor | null): RichNode[] | null => {
  const value = (editor?.children ?? []) as RichNode[];
  return isEmpty(value) ? null : value;
};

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
  placeholder = "Type / for a block or a picture, @ for who takes part, # for what is noted: “Take the @mouse, keep it at #temperature …”",
}: {
  initial?: RichNode[];
  /** The protocol's pictures so far (`Protocol.media`). */
  media?: readonly MediaStoreFragment[] | null;
  editorRef: MutableRefObject<PlateEditor | null>;
  onValueChange?: (value: Value) => void;
  placeholder?: string;
}) => {
  const images = useProtocolImagePlugin();
  const editor = useDocumentEditor(initial, { plugins: [images, RoleMentionPlugin, RoleTriggerPlugin, ParameterMentionPlugin, ParameterTriggerPlugin], commands: PROTOCOL_COMMANDS });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor, editorRef]);
  return (
    <ProtocolMediaProvider media={media}>
      <DocumentEditor editor={editor} placeholder={placeholder} commands={PROTOCOL_COMMANDS} contentClassName="min-h-48" onValueChange={onValueChange} />
    </ProtocolMediaProvider>
  );
};

/** The written procedure. Edited in the protocol editor, with its participants: a save is a new version; recorded events keep theirs. */
export const ProtocolDocument = ({ protocol }: { protocol: DetailProtocolFragment }) => {
  const navigate = useNavigate();
  const document = useMemo(() => documentOf(protocol), [protocol]);
  const roles = useMemo(() => mentionedFromProtocol(protocol.roles), [protocol.roles]);
  const parameters = useMemo(() => mentionedFromParameters(protocol.parameters), [protocol.parameters]);
  return (
    <Panel
      title="Procedure"
      flush
      actions={
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate(editProtocolLink(protocol.id))}>
          <Pencil className="mr-1 h-3 w-3" /> {document ? "Edit" : "Write steps"}
        </Button>
      }
    >
      {document ? (
        <ProcedureView value={document} media={protocol.media} roles={roles} parameters={parameters} className="px-8 py-6 text-[0.95rem] [&_li]:my-1" />
      ) : (
        <div className="px-8 py-10 text-sm text-muted-foreground">
          No written steps yet. Write them as you would in a notebook, naming who takes part with @ and what is noted with #: “First take the @mouse …”
        </div>
      )}
    </Panel>
  );
};

/** `v2 · now v4`: which version a record followed, and whether the protocol moved on since. */
export const VersionNote = ({ followed, current }: { followed: number; current: number }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="rounded-full border border-border px-2 py-0.5 text-[0.7rem]">v{followed}</span>
    {followed !== current && <span className="text-xs text-muted-foreground">edited since: now v{current}</span>}
  </span>
);
