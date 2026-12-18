import { useSelf } from "@/core/connection/useSelf";
import type { AwaitedDialogProps } from "@/core/dialogs/DialogProvider";
import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { useOperation } from "@/core/modules/hooks/useOperation";
import type { JSONObject } from "@/core/types";
import { Alert, AlertDescription } from "@/core/ui/alert";
import { Badge } from "@/core/ui/badge";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import Timestamp from "@/core/ui/timestamp";
import { cn } from "@/core/util/utils";
import { useApprovalInstallersQuery } from "@/rekuest/api/graphql";
import { CheckCircle2, Rocket, ShieldCheck, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import {
  type ApprovableReleaseFragment,
  GetApprovableReleaseDocument,
  ListReleaseApprovalsDocument,
  useApproveReleaseMutation,
  useGetApprovableReleaseQuery,
} from "../api/graphql";
import { releaseIdentity } from "../appIdentity";
import { AppIcon } from "../components/AppIcon";
import {
  deployableApprovals,
  deployerApps,
  EXPIRY_CHOICES,
  hostsOf,
  isApprovalInstaller,
  releaseRequirements,
  reusableApproval,
} from "../lib/approvals";
import { splitByMandate, useMandateStatuses } from "../lib/mandates";
import { DeployReleaseDialog } from "./DeployReleaseDialog";
import { NoPluginEngine, Section } from "./parts";
import { ReleaseSecrets, useReleaseSecrets } from "./ReleaseSecrets";

/**
 * Which deployer app may start the release as you. One is a line; several
 * are a choice, the ones with a connected host first.
 */
const DeployerChoice = ({
  apps,
  selected,
  onSelect,
}: {
  apps: string[];
  selected?: string;
  onSelect: (app: string) => void;
}) => {
  if (apps.length === 1 && selected) {
    return <p className="font-mono text-sm">{selected}</p>;
  }
  return (
    <Select value={selected} onValueChange={onSelect}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder="Choose a deployer" />
      </SelectTrigger>
      <SelectContent>
        {apps.map((app) => (
          <SelectItem key={app} value={app}>
            <span className="font-mono text-xs">{app}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

/**
 * What the approval hands over, for the user to read before saying yes: the
 * scopes the app signs in with, the services it reaches, the images that run.
 */
const Review = ({ release }: { release: ApprovableReleaseFragment }) => {
  const requirements = useMemo(() => releaseRequirements(release.flavours), [release.flavours]);
  const images = useMemo(
    () => [...new Set(release.flavours.map((flavour) => flavour.image.imageString))],
    [release.flavours],
  );

  return (
    <>
      <Section title="Signs in as you, allowed to">
        {release.scopes.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {release.scopes.map((scope) => (
              <Badge key={scope} variant="secondary" className="font-mono text-xs">
                {scope}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No scopes beyond signing in.</p>
        )}
      </Section>

      {requirements.length > 0 && (
        <Section title="Uses">
          <ul className="flex flex-col gap-1 text-sm">
            {requirements.map((requirement) => (
              <li key={requirement.key} className="flex min-w-0 flex-col">
                <span className="break-all font-mono text-xs">
                  {requirement.service}
                  {requirement.optional && <span className="font-sans text-muted-foreground"> · optional</span>}
                </span>
                {requirement.description && (
                  <span className="text-xs text-muted-foreground">{requirement.description}</span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {images.length > 0 && (
        <Section title={images.length === 1 ? "Runs the image" : "Runs one of the images"}>
          <ul className="flex flex-col gap-0.5">
            {images.map((image) => (
              <li key={image} className="break-all font-mono text-xs text-muted-foreground">
                {image}
              </li>
            ))}
          </ul>
          {!release.digestPinned && (
            <Alert className="mt-1">
              <TriangleAlert className="size-4" />
              <AlertDescription className="text-xs">
                {images.length === 1 ? "This image is" : "Some images are"} referenced by tag, not digest.
                A rebuild pushed under the same tag would run under this approval without asking again.
              </AlertDescription>
            </Alert>
          )}
        </Section>
      )}
    </>
  );
};

const ANY_HOST = "__any__";

/**
 * Install a release, in two steps. First authorize it: a lok mandate lets
 * the chosen deployer app start it signed in as you, recorded as a kabinet
 * approval pinned to the release's digest. Nothing runs yet. Then, as its
 * own question, deploy it to a backend (the `deployrelease` dialog, shown in
 * place).
 *
 * A release you already authorized skips the first step: any active approval
 * of yours counts, whichever deployer it names. A new version always needs a
 * new approval: the digest moves. `authorize` asks for the first step anyway,
 * to approve another deployer app.
 *
 * Without a deployer there is nothing to authorize; that is the admin's to
 * fix, and the dialog says so.
 *
 * Awaited (`awaitDialog`, `onResolve` given) it only authorizes, for the
 * deployer `agent` names, and answers with the new approval's id: a deployer
 * asked for it (orkestrator's `request_approval`) and deploys it itself. It
 * asks only after finding no approval it may use, so none is reused here.
 */
export const InstallReleaseDialog = (
  props: { release: string; agent?: string; authorize?: boolean } & AwaitedDialogProps<string>,
) => {
  const { onResolve } = props;
  const approveOnly = onResolve !== undefined;
  const { closeDialog } = useDialog();
  const self = useSelf();
  const { data, error } = useGetApprovableReleaseQuery({ variables: { id: props.release } });
  const installersQuery = useApprovalInstallersQuery();
  const createMandate = useOperation<{ id: string }>("lok.createMandate");
  const revokeMandate = useOperation("lok.revokeMandate");
  const [approve] = useApproveReleaseMutation({
    // Awaited: the deploy step reads the new approval from the refetched release.
    awaitRefetchQueries: true,
    refetchQueries: [
      { query: GetApprovableReleaseDocument, variables: { id: props.release } },
      ListReleaseApprovalsDocument,
    ],
  });

  const installers = useMemo(
    () => (installersQuery.data?.implementations ?? []).filter(isApprovalInstaller),
    [installersQuery.data],
  );
  const apps = useMemo(() => deployerApps(installers), [installers]);

  const [chosenApp, setChosenApp] = useState<string | undefined>(props.agent);
  // Asked for by a deployer: that one, whether or not it offers installs to pick from.
  const agent =
    approveOnly && props.agent ? props.agent : chosenApp && apps.includes(chosenApp) ? chosenApp : apps.at(0);
  const hosts = useMemo(() => (agent ? hostsOf(installers, agent) : []), [installers, agent]);

  // Optional: pin the mandate to one host's device. Default is any host of
  // the deployer app; the host is chosen when deploying.
  const [onlyHost, setOnlyHost] = useState<string>(ANY_HOST);
  const lockedHost = hosts.find((host) => host.id === onlyHost && host.agent.device);
  const [expiresInDays, setExpiresInDays] = useState<number | null>(null);
  const [maxClients, setMaxClients] = useState("");
  const [deploying, setDeploying] = useState(false);
  const [justAuthorized, setJustAuthorized] = useState(false);
  // Asked for from the deploy step: approve another deployer app.
  const [another, setAnother] = useState(false);

  const release = data?.release;
  // Refused by lok while a required setting has no value: asked before, not after.
  const secrets = useReleaseSecrets(release);
  // Awaited, a deployer already found none it may use: a new one is made.
  // Only approvals whose lok mandate still works count: one that expired or
  // was withdrawn in lok still reads "active" here, and is authorized anew.
  const owned = useMemo(
    () => deployableApprovals(release?.approvals ?? [], self.userId),
    [release, self.userId],
  );
  const mandates = useMandateStatuses(owned);
  const usable = useMemo(() => splitByMandate(owned, mandates).live, [owned, mandates]);
  const existing = !approveOnly && release && agent ? reusableApproval(usable, agent, self.userId) : undefined;
  const authorized = usable.length > 0;

  const maxClientsValue = maxClients.trim() === "" ? null : Number(maxClients);
  const maxClientsInvalid = maxClientsValue !== null && (!Number.isInteger(maxClientsValue) || maxClientsValue < 1);

  const newApproval = async (target: ApprovableReleaseFragment, agentIdentifier: string): Promise<string> => {
    const mandate = await createMandate({
      agent: agentIdentifier,
      manifest: target.mandateManifest as JSONObject,
      attestation: target.approvalDigest,
      agentDeviceId: lockedHost?.agent.device?.deviceId ?? null,
      maxClients: maxClientsValue,
      expiresInDays,
      settingPicks: secrets.settingPicks,
    });
    try {
      const result = await approve({
        variables: {
          input: {
            release: target.id,
            mandate: mandate.id,
            agent: agentIdentifier,
            digest: target.approvalDigest,
          },
        },
      });
      const id = result.data?.approveRelease.id;
      if (!id) throw new Error("Kabinet did not record the approval");
      return id;
    } catch (cause) {
      // A mandate with no approval is a standing grant nothing tracks: take
      // it back rather than leave it live in lok.
      await revokeMandate({ id: mandate.id }).catch(() => undefined);
      throw cause;
    }
  };

  // Stays open on success: the deploy step follows in the same dialog, or,
  // awaited, the approval is the answer (and awaitDialog closes it).
  const { submit, submitting: busy } = useDialogSubmit(
    async () => {
      if (!release || !agent) return null;
      return await newApproval(release, agent);
    },
    {
      errorTitle: "Couldn't authorize the release",
      close: false,
      onSuccess: (approval) => {
        if (!approval) return;
        if (approveOnly) {
          onResolve(approval);
          return;
        }
        setJustAuthorized(true);
        setDeploying(true);
      },
    },
  );

  if (error) {
    return <ErrorNote error={error} title="Couldn't load the release" />;
  }
  if (!release || !mandates) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  // The second step, and the only one for a release already authorized.
  if (!approveOnly && (deploying || (authorized && !props.authorize && !another))) {
    return (
      <DeployReleaseDialog
        release={props.release}
        // Just authorized: that deployer. Skipped here: whatever the caller asked for.
        agent={deploying ? agent : props.agent}
        justAuthorized={justAuthorized}
        onAuthorize={(next) => {
          if (next) setChosenApp(next);
          setJustAuthorized(false);
          setDeploying(false);
          setAnother(true);
        }}
      />
    );
  }
  // Wait for the deployers too, so the form does not flash before "none".
  if (!installersQuery.data && !installersQuery.error) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  const identity = releaseIdentity(release);
  const noDeployers = !approveOnly && installersQuery.data && apps.length === 0;

  return (
    // `min-w-0`: DialogContent is a grid, whose items otherwise grow to their
    // longest unbreakable line (an image reference) past the dialog's edge.
    <div className="flex min-w-0 flex-col gap-5">
      <DialogHeader>
        <div className="flex items-center gap-3">
          <AppIcon app={identity} size={40} className="size-10" />
          <div className="min-w-0">
            <DialogTitle>
              Install {identity.name} <span className="font-mono text-base text-muted-foreground">v{release.version}</span>
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm font-light">
              {approveOnly
                ? `${agent ?? "A deployer"} asks you to authorize it to run signed in as you, limited to what is listed here. It deploys it once you do. Revoke the approval to sign it out.`
                : "First authorize it to run signed in as you, limited to what is listed here. You are then asked where to deploy it. Revoke the approval to sign it out."}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      {noDeployers ? (
        <NoPluginEngine />
      ) : approveOnly && props.agent ? (
        <Section title="Deployed by">
          <p className="font-mono text-sm">{props.agent}</p>
        </Section>
      ) : (
        <Section title="Deployed by">
          {installersQuery.error ? (
            <p className="text-sm text-destructive">{installersQuery.error.message}</p>
          ) : (
            <DeployerChoice apps={apps} selected={agent} onSelect={setChosenApp} />
          )}
        </Section>
      )}

      {noDeployers ? null : existing ? (
        <p className="flex items-start gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
          <span>
            Already authorized for <span className="font-mono">{existing.agent}</span>{" "}
            <Timestamp date={existing.createdAt} relative />. Deploy it to a backend to run it.
          </span>
        </p>
      ) : (
        <>
          <Review release={release} />
          <ReleaseSecrets secrets={secrets} />

          {agent && (
            <Section title="Limits">
              <div className="flex flex-col gap-3">
                {hosts.some((host) => host.agent.device) && (
                  <div className="flex items-center justify-between gap-3">
                    <Label className="font-normal">May be started on</Label>
                    <Select value={onlyHost} onValueChange={setOnlyHost}>
                      <SelectTrigger className="h-8 w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ANY_HOST}>Any host</SelectItem>
                        {hosts
                          .filter((host) => host.agent.device)
                          .map((host) => (
                            <SelectItem key={host.id} value={host.id}>
                              Only {host.agent.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <Label className="font-normal">New instances may start</Label>
                  <Select
                    value={String(expiresInDays)}
                    onValueChange={(value) => setExpiresInDays(value === "null" ? null : Number(value))}
                  >
                    <SelectTrigger className="h-8 w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EXPIRY_CHOICES.map((choice) => (
                        <SelectItem key={String(choice.days)} value={String(choice.days)}>
                          {choice.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="install-max-clients" className="font-normal">
                    At most this many at once
                  </Label>
                  <Input
                    id="install-max-clients"
                    inputMode="numeric"
                    placeholder="No limit"
                    value={maxClients}
                    onChange={(event) => setMaxClients(event.target.value)}
                    className={cn("h-8 w-40", maxClientsInvalid && "border-destructive")}
                  />
                </div>
              </div>
            </Section>
          )}
        </>
      )}

      <DialogFooter>
        {noDeployers ? (
          <Button variant="outline" onClick={() => closeDialog()}>
            Close
          </Button>
        ) : existing ? (
          <>
            <Button variant="outline" onClick={() => closeDialog()}>
              Cancel
            </Button>
            <Button onClick={() => setDeploying(true)}>
              <Rocket />
              Deploy…
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={() => closeDialog()} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={busy || !agent || maxClientsInvalid || secrets.blocked || secrets.loading}>
              <ShieldCheck />
              {busy ? "Authorizing…" : "Authorize"}
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  );
};
