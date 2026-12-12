import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { PageAction } from "@/core/ui/page-action";
import Timestamp from "@/core/ui/timestamp";
import { ArchivedBanner } from "@/core/lifecycle/ArchivedBanner";
import { Archive, ArchiveRestore, PenSquare, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "@/core/notify";
import {
  ListMailAccountsDocument,
  useGetMailAccountQuery,
  useReinstateMailAccountMutation,
  useSyncMailAccountMutation,
} from "../api/graphql";
import { AccountChanges, changesRoute } from "../components/changes/AccountChanges";
import { InfoList } from "../components/InfoList";
import { ProblemBanner } from "../components/ProblemBanner";
import { AccountSettings } from "../components/settings/AccountSettings";
import { reportKuvertErrorAs } from "../errors";
import { KUVERT_HELP } from "../help";
import { MailAccount } from "../linkers";

/** A mailbox: what is wrong with it (if anything), and its settings: names, what goes to the server, folders, categories, sign-in. */
const AccountPage = asDetailQueryRoute(useGetMailAccountQuery, ({ data, refetch }) => {
  const account = data.mailAccount;
  const { openSheet, openDialog } = useDialog();
  const retired = account.retirement;
  const [reinstate, { loading: reinstating }] = useReinstateMailAccountMutation({
    variables: { id: account.id },
    refetchQueries: [ListMailAccountsDocument],
  });
  const [sync, { loading: syncing }] = useSyncMailAccountMutation({ variables: { id: account.id } });
  const server = (host?: string | null, port?: number | null, security?: string) =>
    host ? `${host}:${port ?? ""} (${security?.toLowerCase()})` : null;

  return (
    <MailAccount.ModelPage
      title={account.name || account.emailAddress}
      object={account}
      help={KUVERT_HELP.account}
      pageActions={
        <>
          <PageAction
            size="sm"
            collapse="icon"
            icon={<RefreshCw className={"h-4 w-4" + (syncing || account.syncing ? " animate-spin" : "")} />}
            disabled={syncing || account.syncing || !!retired}
            title={retired ? "A retired mailbox is not synced" : undefined}
            onClick={() =>
              sync()
                .then((r) => {
                  const result = r.data?.syncMailAccount;
                  void refetch();
                  toast.success(
                    result
                      ? `Synced ${result.folders} folders: ${result.created} new` + (result.more ? ", more to come" : "")
                      : "Synced",
                  );
                })
                .catch(reportKuvertErrorAs("Couldn't sync the mailbox"))
            }
          >
            Sync now
          </PageAction>
          {account.canSend && !retired && (
            <PageAction
              size="sm"
              collapse="icon"
              icon={<PenSquare className="h-4 w-4" />}
              onClick={() => openSheet("kuvertcompose", { account: account.id }, { size: "large" })}
            >
              Compose
            </PageAction>
          )}
          {account.isOwner &&
            (retired ? (
              <PageAction
                size="sm"
                collapse="icon"
                icon={<ArchiveRestore className="h-4 w-4" />}
                disabled={reinstating}
                onClick={() =>
                  reinstate()
                    .then(() => toast.success("Mailbox reinstated"))
                    .catch(reportKuvertErrorAs("Couldn't reinstate the mailbox"))
                }
              >
                Reinstate
              </PageAction>
            ) : (
              <PageAction
                size="sm"
                collapse="icon"
                icon={<Archive className="h-4 w-4" />}
                onClick={() => openDialog("kuvertretireaccount", { id: account.id }, { size: "small" })}
              >
                Retire
              </PageAction>
            ))}
          <MailAccount.ObjectButton alwaysShow object={account} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoList
            rows={[
              ["Address", account.emailAddress],
              ["Provider", account.mailProvider ? account.mailProvider.name : "none (removed)"],
              ["Status", account.status.toLowerCase().replace("_", " ")],
              ["Sharing", account.visibility.toLowerCase()],
              ["Reads via", account.protocol],
              ["Incoming", server(account.incomingHost, account.incomingPort, account.incomingSecurity)],
              ["Outgoing", server(account.smtpHost, account.smtpPort, account.smtpSecurity) ?? "cannot send"],
              ["Login", `${account.username} (${account.authMethod === "XOAUTH2" ? "OAuth" : "password"})`],
              [
                "Unsynced",
                account.pendingChanges + account.failedChanges > 0 && (
                  <Link to={changesRoute(account.id)} className="underline-offset-2 hover:underline">
                    {account.pendingChanges} pending{account.failedChanges > 0 && `, ${account.failedChanges} failed`}
                  </Link>
                ),
              ],
              ["Last synced", account.lastSyncedAt && <Timestamp date={account.lastSyncedAt} relative />],
              ["Backfill", account.backfillDone ? "complete" : "in progress"],
              ["Linked", <Timestamp date={account.createdAt} relative />],
              ["Retired", retired && <Timestamp date={retired.createdAt} relative />],
              ["Why", retired?.reason],
              [
                "Linked by",
                account.creator && <StructureDisplay identifier="@lok/user" id={account.creator.sub} variant="chip" />,
              ],
              [
                "Shared with",
                account.sharedWith.length > 0 && (
                  <div className="flex flex-col gap-1">
                    {account.sharedWith.map((u) => (
                      <StructureDisplay key={u.id} identifier="@lok/user" id={u.sub} variant="chip" />
                    ))}
                  </div>
                ),
              ],
            ]}
          />
        </Sidebars.Tab>
      }
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-3">
        {retired && (
          <ArchivedBanner label="Retired" archive={retired}>
            Read-only: never synced or sent from.
          </ArchivedBanner>
        )}
        <ProblemBanner account={account} />
        <AccountChanges account={account} />
        <AccountSettings account={account} />
      </div>
    </MailAccount.ModelPage>
  );
});

export default AccountPage;
