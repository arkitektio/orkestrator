import { DialogButton } from "@/core/ui/dialog-button";
import { FilterToggle } from "@/core/ui/filter-bar";
import { parseAsBoolean, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { Archive } from "lucide-react";
import MailAccountList, { AddMailboxButton } from "../components/lists/MailAccountList";
import { KUVERT_HELP } from "../help";
import { MailAccount } from "../linkers";

const RETIRED = { retired: true };

const AccountsPage = () => {
  const [retired, setRetired] = useQueryState("retired", parseAsBoolean.withDefault(false));
  return (
    <MailAccount.ListPage
      title="Mailboxes"
      help={KUVERT_HELP.accounts}
      pageActions={
        <DialogButton name="kuvertlink" size="sm" variant="outline" dialogProps={{}} options={{ size: "medium" }}>
          Add mailbox
        </DialogButton>
      }
    >
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
        <FilterToggle pressed={retired} onPressedChange={(next) => setRetired(next || null)} icon={Archive}>
          Retired
        </FilterToggle>
      </div>
      <div className="p-3">
        <MailAccountList
          title=""
          filters={retired ? RETIRED : undefined}
          emptyDescription={retired ? "No retired mailboxes." : "Add a mailbox to read and send its mail here."}
          emptyActions={retired ? undefined : <AddMailboxButton />}
        />
      </div>
    </MailAccount.ListPage>
  );
};

export default AccountsPage;
