import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { Kbd } from "@/core/ui/kbd";
import { Spinner } from "@/core/ui/spinner";
import { useState } from "react";
import { toast } from "@/core/notify";
import {
  ListOutboxDocument,
  MessageHeaderFragment,
  OutgoingStatus,
  useGetMessageBodyQuery,
  useSendMessageMutation,
} from "../../api/graphql";
import { asKuvertError, codedError } from "../../errors";
import { fromText, isEmpty, type RichNode } from "@/core/richtext/nodes";
import { toMailHtml, toText } from "../../editor/serialize";
import { addressLabel, quoteForReply, replyRecipients, replySubject } from "../../format";
import { RichTextContent, RichTextEditor, RichTextToolbar, useRichTextEditor } from "@/core/richtext/RichText";

/**
 * The quick answer under a conversation, as in shadcn's mail example: write
 * (with formatting), ⌘/Ctrl+Enter, sent as HTML and text with the original
 * quoted below. Anything more — Cc, attachments — continues in the full
 * editor with the formatting kept.
 */
export const InlineReply = ({ message }: { message: MessageHeaderFragment }) => {
  const editor = useRichTextEditor();
  const [empty, setEmpty] = useState(true);
  const { openSheet } = useDialog();
  const [send, { loading }] = useSendMessageMutation({ refetchQueries: [ListOutboxDocument] });
  // The text quoted under the reply: the newest card's body, usually in the cache already.
  const body = useGetMessageBodyQuery({ variables: { id: message.id } }).data?.message;
  const { to } = replyRecipients(message, message.account.emailAddress, false);
  // A reply that did not go out says why under the editor, which keeps the text.
  const [failure, setFailure] = useState<unknown>(null);

  const submit = () => {
    setFailure(null);
    const doc = [...(editor.children as RichNode[]), ...fromText(quoteForReply({ ...message, textBody: body?.textBody ?? "" }))];
    return send({
      variables: {
        input: {
          account: message.account.id,
          to,
          subject: replySubject(message.subject),
          text: toText(doc),
          html: toMailHtml(doc),
          inReplyTo: message.id,
        },
      },
    })
      .then((r) => {
        const sent = r.data?.sendMessage;
        if (sent?.status === OutgoingStatus.Failed) {
          setFailure(codedError(sent.errorCode, sent.error, "The outgoing server did not take the reply."));
          return;
        }
        toast.success("Reply sent");
        editor.tf.reset();
        setEmpty(true);
      })
      .catch((e) => setFailure(asKuvertError(e)));
  };

  const ready = !empty && to.length > 0 && !loading && !!body;

  return (
    <form
      className="overflow-hidden rounded-xl border bg-card shadow-sm focus-within:ring-2 focus-within:ring-ring/30"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && ready) {
          e.preventDefault();
          void submit();
        }
      }}
    >
      <RichTextEditor editor={editor} onEmptyChange={setEmpty}>
        <RichTextContent className="max-h-96 min-h-24 overflow-y-auto" placeholder={`Reply ${to.map(addressLabel).join(", ")}…`} />
        <ErrorNote error={failure} title="Couldn't send the reply" variant="line" className="px-3 pb-2" />
        <div className="flex items-center gap-2 px-3 pb-3">
          <RichTextToolbar />
          <Button
            type="button"
            variant="link"
            size="sm"
            className="ml-auto px-0 text-xs text-muted-foreground"
            onClick={() => {
              const content = editor.children as RichNode[];
              openSheet(
                "kuvertcompose",
                { replyTo: message.id, mode: "reply", content: isEmpty(content) ? undefined : content },
                { size: "large" },
              );
            }}
          >
            Open in the editor
          </Button>
          <Button type="submit" size="sm" className="gap-2" disabled={!ready}>
            {loading && <Spinner />}
            Send
            <Kbd className="bg-primary-foreground/15 text-primary-foreground">⌘↵</Kbd>
          </Button>
        </div>
      </RichTextEditor>
    </form>
  );
};
