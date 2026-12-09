import { reportError } from "@/core/notify";
import { fromText, isEmpty, type RichNode } from "@/core/richtext/nodes";
import { DocumentEditor, DocumentView, useDocumentEditor } from "@/core/richtext/document/DocumentEditor";
import { Button } from "@/core/ui/button";
import { Pencil } from "lucide-react";
import { Panel } from "../knowledge/parts";
import type { PlateEditor } from "platejs/react";
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import { type DetailProtocolFragment, useUpdateProtocolMutation } from "../../api/graphql";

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

/** A framed editor for written steps; `editorRef` holds it for the form that submits. */
export const ProcedureEditor = ({
  initial,
  editorRef,
  placeholder = "Type / for a block: steps, a checklist, a safety note …",
}: {
  initial?: RichNode[];
  editorRef: MutableRefObject<PlateEditor | null>;
  placeholder?: string;
}) => {
  const editor = useDocumentEditor(initial);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor, editorRef]);
  return <DocumentEditor editor={editor} placeholder={placeholder} contentClassName="min-h-48" />;
};

/** The written procedure, edited in place: a save is a new version; recorded events keep theirs. */
export const ProtocolDocument = ({ protocol }: { protocol: DetailProtocolFragment }) => {
  const [editing, setEditing] = useState(false);
  const editorRef = useRef<PlateEditor | null>(null);
  const [update, { loading }] = useUpdateProtocolMutation({ refetchQueries: ["GetProtocol", "GetProtocols"] });
  const document = useMemo(() => documentOf(protocol), [protocol]);

  const save = async () => {
    try {
      await update({ variables: { input: { id: protocol.id, document: documentToSend(editorRef.current) ?? [] } } });
      setEditing(false);
    } catch (error) {
      reportError(error, { title: "Couldn't save the procedure" });
    }
  };
  return (
    <Panel
      title="Procedure"
      flush
      actions={
        editing ? (
          <>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" className="h-7 text-xs" disabled={loading} onClick={save}>
              Save
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(true)}>
            <Pencil className="mr-1 h-3 w-3" /> {document ? "Edit" : "Write steps"}
          </Button>
        )
      }
    >
      {editing ? (
        <div className="p-3">
          <ProcedureEditor initial={document} editorRef={editorRef} />
        </div>
      ) : document ? (
        <DocumentView value={document} className="px-8 py-6 text-[0.95rem] [&_li]:my-1" />
      ) : (
        <div className="px-8 py-10 text-sm text-muted-foreground">
          No written steps yet. Write them here: numbered steps, checklists, safety notes, columns.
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
