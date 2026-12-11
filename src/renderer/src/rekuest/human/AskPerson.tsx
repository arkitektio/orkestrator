import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { Textarea } from "@/core/ui/textarea";
import { ListPlus } from "lucide-react";
import { useState } from "react";
import { usePeopleQuery } from "../api/graphql";
import { AssignErrorNote } from "../components/AssignErrorNote";
import { useAssign } from "../hooks/useAssign";

/** The person picked, and their implementation of `interface` (every person has review and todo). */
const PersonPicker = (props: {
  builtin: "review" | "todo" | "perform";
  value?: string;
  onChange: (implementation: string) => void;
}) => {
  const { data } = usePeopleQuery();
  const people = (data?.agents ?? [])
    .map((agent) => ({
      agent,
      implementation: agent.implementations.find((i) => i.interface === props.builtin)?.id,
    }))
    .filter((person): person is { agent: (typeof person)["agent"]; implementation: string } => !!person.implementation);
  return (
    <Select value={props.value} onValueChange={props.onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Who?" />
      </SelectTrigger>
      <SelectContent>
        {people.map(({ agent, implementation }) => (
          <SelectItem key={implementation} value={implementation}>
            {agent.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const useSend = () => {
  const { assign } = useAssign();
  const { closeDialog } = useDialog();
  const [failure, setFailure] = useState<unknown>(null);
  const [sending, setSending] = useState(false);
  const send = (implementation: string, args: Record<string, unknown>) => sendEach(implementation, [args]);
  /** One task per args, in order. */
  const sendEach = async (implementation: string, each: Record<string, unknown>[]) => {
    setSending(true);
    setFailure(null);
    try {
      for (const args of each) await assign({ implementation, args, capture: false });
      closeDialog();
    } catch (e) {
      setFailure(e);
    } finally {
      setSending(false);
    }
  };
  return { send, sendEach, failure, sending };
};

/** Ask someone in the organization to review what is selected. */
export const AskReviewDialog = (props: { subjects: { identifier: string; id: string }[] }) => {
  const [person, setPerson] = useState<string>();
  const [question, setQuestion] = useState("");
  const { sendEach, failure, sending } = useSend();
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Ask for a review</DialogTitle>
        <DialogDescription>
          {props.subjects.length === 1 ? "It goes" : `${props.subjects.length} items go, one task each,`} to their inbox; they approve or not.
        </DialogDescription>
      </DialogHeader>
      <PersonPicker builtin="review" value={person} onChange={setPerson} />
      <Textarea placeholder="What should they look at? (optional)" value={question} onChange={(e) => setQuestion(e.target.value)} />
      <AssignErrorNote error={failure} />
      <DialogFooter>
        <Button
          disabled={!person || sending}
          onClick={() =>
            person &&
            sendEach(
              person,
              props.subjects.map((s) => ({
                subject: { __identifier: s.identifier, object: s.id },
                question: question || null,
              })),
            )
          }
        >
          Send
        </Button>
      </DialogFooter>
    </div>
  );
};

/** Ask someone in the organization to do a protocol; they record it when done. */
export const AskPerformDialog = (props: { protocol: string; name?: string }) => {
  const [person, setPerson] = useState<string>();
  const [note, setNote] = useState("");
  const { send, failure, sending } = useSend();
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Ask to perform {props.name ?? "this protocol"}</DialogTitle>
        <DialogDescription>It lands in their inbox; they record the event when it is done.</DialogDescription>
      </DialogHeader>
      <PersonPicker builtin="perform" value={person} onChange={setPerson} />
      <Textarea placeholder="Anything they should know? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <AssignErrorNote error={failure} />
      <DialogFooter>
        <Button
          disabled={!person || sending}
          onClick={() =>
            person &&
            send(person, {
              protocol: { __identifier: "@mikro/protocol", object: props.protocol },
              participants: null,
              note: note || null,
            })
          }
        >
          Send
        </Button>
      </DialogFooter>
    </div>
  );
};

/** Give someone in the organization a to-do. */
export const NewTodoDialog = () => {
  const [person, setPerson] = useState<string>();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const { send, failure, sending } = useSend();
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>New to-do</DialogTitle>
        <DialogDescription>It lands in their inbox.</DialogDescription>
      </DialogHeader>
      <PersonPicker builtin="todo" value={person} onChange={setPerson} />
      <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea placeholder="Details (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
      <AssignErrorNote error={failure} />
      <DialogFooter>
        <Button
          disabled={!person || !title || sending}
          onClick={() => person && send(person, { title, description: description || null, about: null })}
        >
          Send
        </Button>
      </DialogFooter>
    </div>
  );
};

export const NewTodoButton = () => {
  const { openDialog } = useDialog();
  return (
    <Button variant="outline" size="sm" onClick={() => openDialog("newtodo", {})}>
      <ListPlus className="mr-1 h-4 w-4" />
      New to-do
    </Button>
  );
};
