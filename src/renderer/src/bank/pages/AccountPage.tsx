import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { PageAction } from "@/core/ui/page-action";
import Timestamp from "@/core/ui/timestamp";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { BankAccount, BankConnection } from "@/bank/linkers";
import { useDialog } from "@/core/dialogs/registry";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { ArchivedBanner } from "@/core/lifecycle/ArchivedBanner";
import { Archive, ArchiveRestore, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "@/core/notify";
import {
  AccountKind,
  ListTransactionsDocument,
  useAccountSyncsSubscription,
  useBalanceHistoryQuery,
  useForecastQuery,
  useGetBankAccountQuery,
  useMergedPositionsQuery,
  useSyncAccountMutation,
  useUnarchiveBankAccountMutation,
  ListBankAccountsDocument,
} from "../api/graphql";
import { useBank } from "../api/funcs";
import { ProblemBanner } from "../components/ProblemBanner";
import { reportBankErrorAs } from "../errors";
import { syncBudget } from "../sync";
import { BalanceChart } from "../components/charts/BalanceChart";
import { useTransactionFilterBar } from "../components/filter/TransactionFilterBar";
import { InfoList } from "@/core/ui/info-list";
import { AccountInsightsTab } from "../components/insights/tabs/AccountInsightsTab";
import ReviewTransactionList from "../components/lists/ReviewTransactionList";
import { Money } from "../components/Money";
import { daysAgo, formatDay, formatIban, isoDay } from "../format";
import { positionsOf } from "../components/holdings/holdings";
import { PortfolioOverview } from "../components/holdings/PortfolioOverview";
import { Input } from "@/core/ui/input";
import { BANK_HELP } from "../help";

const RANGES = { "30": 30, "90": 90, "365": 365 } as const;
type Range = keyof typeof RANGES;

const AccountPage = asDetailQueryRoute(useGetBankAccountQuery, ({ data, refetch }) => {
  const account = data.bankAccount;
  const [range, setRange] = useState<Range>("90");
  const [showForecast, setShowForecast] = useState(false);
  const base = useMemo(() => ({ accounts: [account.id] }), [account.id]);
  const { filters, ordering, actions } = useTransactionFilterBar(base, {
    kinds: account.kind === AccountKind.Depot,
  });

  const history = useBalanceHistoryQuery({
    variables: { account: account.id, dateFrom: daysAgo(RANGES[range]) },
  });
  const forecast = useForecastQuery({
    variables: { account: account.id, horizonDays: 60, includeDetected: false, includeBudgets: true },
    skip: !showForecast,
  });

  const { openDialog } = useDialog();
  const archived = account.archive;
  const [unarchive, { loading: unarchiving }] = useUnarchiveBankAccountMutation({
    variables: { id: account.id },
    refetchQueries: [ListBankAccountsDocument],
  });
  const budget = syncBudget(account);
  const [sync, { loading: syncing }] = useSyncAccountMutation({
    variables: { id: account.id },
    refetchQueries: [ListTransactionsDocument],
  });

  // A depot's positions, merged on the server: today's by default, or as of a
  // chosen day (its latest synced day on or before it).
  const depot = account.kind === AccountKind.Depot;
  const [asOf, setAsOf] = useState("");
  // Only the positions are read: a one-day window keeps the server from
  // working out the depot's whole valuation history alongside them.
  const positionsDay = asOf || daysAgo(0);
  const merged = useMergedPositionsQuery({
    variables: { accounts: [account.id], asOf: positionsDay, dateFrom: positionsDay },
    skip: !depot,
  });
  const positions = useMemo(
    () => positionsOf(merged.data?.portfolioInsights.mergedPositions ?? []),
    [merged.data],
  );

  // A background sweep finished this account: pull the new rows in.
  const client = useBank();
  useAccountSyncsSubscription({
    variables: { account: account.id },
    onData: () => {
      void refetch();
      void history.refetch();
      if (depot) void merged.refetch();
      void client.refetchQueries({ include: [ListTransactionsDocument] });
    },
  });

  const name = account.name || account.product || formatIban(account.iban) || "Account";
  const balance = account.latestBalance;

  return (
    <BankAccount.ModelPage
      help={BANK_HELP.account}
      title={name}
      object={account}
      pageActions={
        <>
          {depot && (
            <PageAction.Slot collapse="hide" priority={-5}>
              <Input
                type="date"
                aria-label="Holdings as of"
                title="Holdings as of a past day"
                value={asOf}
                max={isoDay(new Date())}
                onChange={(e) => setAsOf(e.target.value)}
                className="h-8 w-36 text-xs"
              />
            </PageAction.Slot>
          )}
          {actions}
          <PageAction
            size="sm"
            collapse="icon"
            icon={<RefreshCw className={"h-4 w-4" + (syncing || account.isSyncing ? " animate-spin" : "")} />}
            disabled={syncing || account.isSyncing || budget.blocked || !!archived}
            title={archived ? "An archived account is not synced" : budget.title}
            onClick={() =>
              sync()
                .then((r) => {
                  const result = r.data?.syncAccount;
                  toast.success(
                    result
                      ? `Synced: ${result.created} new, ${result.updated} updated` +
                          (result.holdings ? `, ${result.holdings} positions` : "")
                      : "Synced",
                  );
                })
                .catch(reportBankErrorAs("Couldn't sync the account", account))
            }
          >
            Sync now
          </PageAction>
          {archived ? (
            <PageAction
              size="sm"
              collapse="icon"
              icon={<ArchiveRestore className="h-4 w-4" />}
              disabled={unarchiving}
              onClick={() =>
                unarchive()
                  .then(() => toast.success("Account unarchived"))
                  .catch(reportBankErrorAs("Couldn't unarchive the account", account))
              }
            >
              Unarchive
            </PageAction>
          ) : (
            <PageAction
              size="sm"
              collapse="icon"
              icon={<Archive className="h-4 w-4" />}
              onClick={() => openDialog("bankarchiveaccount", { id: account.id }, { size: "small" })}
            >
              Archive
            </PageAction>
          )}
        </>
      }
      additionalSidebars={
        <>
          <Sidebars.Tab label="Info">
            <InfoList
              rows={[
                ["IBAN", account.iban && <span className="font-mono text-xs">{formatIban(account.iban)}</span>],
                ["Kind", account.kind.toLowerCase()],
                ["Product", account.product],
                ["Currency", account.currency],
                [
                  "Bank",
                  account.connection && (
                    <BankConnection.DetailLink object={account.connection}>
                      {account.connection.aspspName}
                    </BankConnection.DetailLink>
                  ),
                ],
                ["Linked", <Timestamp date={account.createdAt} relative />],
                ["Last sync", account.lastSyncedAt && <Timestamp date={account.lastSyncedAt} relative />],
                ["Syncs left today", budget.remaining],
                ["Next sync allowed", budget.until && <Timestamp date={budget.until} relative />],
                ["Balance as of", balance && `${formatDay(balance.date)} (${balance.balanceType})`],
                ["Archived", archived && <Timestamp date={archived.createdAt} relative />],
                [
                  "Archived by",
                  archived?.user && <StructureDisplay identifier="@lok/user" id={archived.user.sub} variant="chip" />,
                ],
                ["Why", archived?.reason],
              ]}
            />
          </Sidebars.Tab>
          <Sidebars.Tab label="Insights">
            <AccountInsightsTab account={account.id} />
          </Sidebars.Tab>
        </>
      }
      defaultSidebar="Info"
    >
      <div className="p-6 flex flex-col gap-6">
        {archived && <ArchivedBanner archive={archived}>Read-only and never synced.</ArchivedBanner>}
        <ProblemBanner
          code={account.lastErrorCode}
          message={account.lastError}
          needsReauth={account.connection?.needsReauth}
          nextSyncAllowedAt={account.nextSyncAllowedAt}
          relink={account.connection}
        />

        {depot && (
          <>
            {asOf && (
              <div className="text-xs text-muted-foreground">
                Holdings as of {formatDay(asOf)} ·{" "}
                <button type="button" className="underline-offset-2 hover:underline" onClick={() => setAsOf("")}>
                  back to today
                </button>
              </div>
            )}
            <PortfolioOverview positions={positions} />
          </>
        )}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs text-muted-foreground">{depot ? "Value over time" : "Balance"}</div>
            {!depot && (
              <div className="text-3xl font-semibold">
                {balance ? <Money amount={balance.amount} currency={balance.currency} /> : "—"}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={range}
              onValueChange={(v) => v && setRange(v as Range)}
            >
              <ToggleGroupItem value="30">30d</ToggleGroupItem>
              <ToggleGroupItem value="90">90d</ToggleGroupItem>
              <ToggleGroupItem value="365">1y</ToggleGroupItem>
            </ToggleGroup>
            {!depot && (
              <ToggleGroup
                type="multiple"
                size="sm"
                variant="outline"
                value={showForecast ? ["forecast"] : []}
                onValueChange={(v) => setShowForecast(v.includes("forecast"))}
              >
                <ToggleGroupItem value="forecast">Forecast</ToggleGroupItem>
              </ToggleGroup>
            )}
          </div>
        </div>

        <BalanceChart
          history={history.data?.balanceHistory ?? []}
          forecast={showForecast ? forecast.data?.forecast ?? [] : []}
          currency={account.currency}
        />

        <ReviewTransactionList filters={filters} ordering={ordering} defaultLimit={30} title={depot ? "Activity" : "Transactions"} />
      </div>
    </BankAccount.ModelPage>
  );
});

export default AccountPage;
