import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Pin, PinOff } from "lucide-react";
import { usePinEntityKindMutation } from "../../api/graphql";

/** Pins a kind to the Knowledge page, or unpins it: it then shows under "Pinned kinds" there. */
export const PinKindButton = ({ kind }: { kind: { id: string; pinned: boolean } }) => {
  const [pin, { loading }] = usePinEntityKindMutation({ refetchQueries: ["PinnedEntityKinds"] });
  const toggle = () =>
    pin({ variables: { id: kind.id, pin: !kind.pinned } }).catch((error) =>
      reportError(error, "Couldn't pin the kind"),
    );
  return (
    <Button variant="outline" size="sm" onClick={toggle} disabled={loading}>
      {kind.pinned ? <PinOff className="mr-1 h-3 w-3" /> : <Pin className="mr-1 h-3 w-3" />}
      {kind.pinned ? "Unpin from Knowledge" : "Pin to Knowledge"}
    </Button>
  );
};
