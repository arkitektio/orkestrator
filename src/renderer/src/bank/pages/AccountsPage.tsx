import { DialogButton } from "@/core/ui/dialog-button";
import { FilterToggle } from "@/core/ui/filter-bar";
import { parseAsBoolean, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { BankAccount } from "@/bank/linkers";
import { Archive } from "lucide-react";
import AccountList from "../components/lists/AccountList";
import { BANK_HELP } from "../help";

const ARCHIVED = { archived: true };

const AccountsPage = () => {
  const [archived, setArchived] = useQueryState("archived", parseAsBoolean.withDefault(false));
  return (
    <BankAccount.ListPage
      help={BANK_HELP.accounts}
      title="Accounts"
      pageActions={
        <DialogButton name="banklink" size="sm" variant="outline" dialogProps={{}} options={{ size: "medium" }}>
          Link bank
        </DialogButton>
      }
    >
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
        <FilterToggle pressed={archived} onPressedChange={(next) => setArchived(next || null)} icon={Archive}>
          Archived
        </FilterToggle>
      </div>
      <div className="p-3">
        <AccountList
          title=""
          filters={archived ? ARCHIVED : undefined}
          emptyDescription={archived ? "No archived accounts." : "Link a bank to see its accounts here."}
        />
      </div>
    </BankAccount.ListPage>
  );
};

export default AccountsPage;
