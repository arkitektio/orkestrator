import { useSelf } from "@/core/connection/useSelf";
import { useDialog } from "@/core/dialogs/registry";
import { toast } from "@/core/notify";
import { Alert, AlertDescription, AlertTitle } from "@/core/ui/alert";
import { Button } from "@/core/ui/button";
import Timestamp from "@/core/ui/timestamp";
import { DemandKind, PortKind, useRunOnImplementationsQuery } from "@/rekuest/api/graphql";
import { RekuestGuard } from "@/rekuest/api/hooks";
import { buildAssignInput } from "@/rekuest/assign";
import { useAssign } from "@/rekuest/hooks/useAssign";
import { notifyAssignError } from "@/rekuest/lib/assignError";
import { CircleArrowUp, Unplug } from "lucide-react";
import { useMemo, useState } from "react";
import { type PodUpkeepQuery, usePodUpkeepQuery } from "../api/graphql";
import { deployableApprovals, reusableApproval } from "../lib/approvals";
import { useAuthorizeRelease } from "../lib/authorize";
import { splitByMandate, useMandateStatuses } from "../lib/mandates";
import { additions, isSilent, needsReview } from "../lib/updates";

type Deployment = PodUpkeepQuery["pod"]["deployment"];
type Approval = NonNullable<Deployment["approval"]>;
type Update = NonNullable<Deployment["flavour"]["release"]["update"]>;

/**
 * Updates the pod: approves the newer release as the running one is approved,
 * after a review where there is something to review, and has the engine run
 * its `upgrade`, which keeps the old pod until the new one signed in.
 */
const UpdateButton = (props: { pod: string; clientId: string; approval: Approval; update: Update }) => {
  const { approval, update } = props;
  const self = useSelf();
  const { awaitDialog } = useDialog();
  const { assign } = useAssign();
  const authorize = useAuthorizeRelease();
  const [busy, setBusy] = useState(false);

  const { data } = useRunOnImplementationsQuery({
    variables: {
      filters: {
        agent: { clientId: props.clientId },
        interface: { exact: "upgrade" },
        action: {
          demands: [{ kind: DemandKind.Args, matches: [{ key: "pod", kind: PortKind.Structure, identifier: "@kabinet/pod" }] }],
        },
      },
    },
  });
  const upgrade = data?.implementations.at(0);

  const owned = useMemo(() => deployableApprovals(update.release.approvals, self.userId), [update, self.userId]);
  const asked = useMemo(() => [approval, ...owned], [approval, owned]);
  const mandates = useMandateStatuses(asked);

  // The app goes on acting as whoever approved it, so only they can approve its update.
  if (approval.approver.sub !== self.userId) {
    return <span className="text-xs text-muted-foreground">Whoever it runs as can update it.</span>;
  }
  if (!upgrade || !mandates) return null;

  const approved = reusableApproval(splitByMandate(owned, mandates).live, approval.agent, self.userId);
  const review = !approved && needsReview(update, mandates[approval.mandateId]);

  const run = async () => {
    setBusy(true);
    try {
      if (review) {
        const answer = await awaitDialog<string>("installrelease", {
          release: update.release.id,
          agent: approval.agent,
        }).catch(() => undefined);
        // Closed without an answer: nothing was approved, so nothing is updated.
        if (!answer) return;
      } else if (!approved) {
        await authorize(update.release, approval.agent);
      }
      await assign(
        buildAssignInput({
          implementation: upgrade.id,
          args: { pod: { __identifier: "@kabinet/pod", object: props.pod } },
        }),
      );
      toast.success(`Updating to ${update.release.name}`);
    } catch (error) {
      notifyAssignError(error, { id: `assign:${upgrade.id}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="sm" onClick={() => void run()} disabled={busy || !upgrade.agent.connected}>
      {review ? "Review and update" : "Update"}
    </Button>
  );
};

/** On a pod: that its engine went silent, and the newer release it could run. Nothing when neither. */
export const PodUpkeep = (props: { pod: string; clientId: string }) => {
  // An older kabinet knows neither: the pod page goes on without them.
  const { data } = usePodUpkeepQuery({ variables: { id: props.pod } });
  if (!data) return null;
  const { backend, deployment } = data.pod;
  const update = deployment.flavour.release.update;
  const more = update ? additions(update) : [];

  return (
    <>
      {isSilent(backend) && (
        <Alert>
          <Unplug />
          <AlertTitle>The engine is offline</AlertTitle>
          <AlertDescription>
            It last reported <Timestamp date={backend.lastHeartbeat} relative />. The app may still run; its status here
            is from then.
          </AlertDescription>
        </Alert>
      )}
      {update && (
        <Alert>
          <CircleArrowUp />
          <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
            Version {update.release.version} is available
            {deployment.approval && (
              <RekuestGuard fallback={null}>
                <UpdateButton pod={props.pod} clientId={props.clientId} approval={deployment.approval} update={update} />
              </RekuestGuard>
            )}
          </AlertTitle>
          <AlertDescription>
            {more.length > 0 ? (
              <>
                It also asks for <span className="font-mono">{more.join(", ")}</span>.
              </>
            ) : (
              "It asks for nothing more than the version you run."
            )}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
};
