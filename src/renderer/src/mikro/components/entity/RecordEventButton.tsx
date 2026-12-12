import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { ErrorNote } from "@/core/ui/error-note";
import { ChevronDown, ClipboardPlus, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGetPlayableProtocolsQuery } from "../../api/graphql";
import { newProtocolLink } from "../protocol/links";
import { canPlay, roleIcon, roleName } from "./roles";

/** The menu's rows: asked for only once it is open. */
const Choices = ({ entity }: { entity: string }) => {
  const { openDialog } = useDialog();
  const navigate = useNavigate();
  const { data, error, loading } = useGetPlayableProtocolsQuery({ variables: { entity }, fetchPolicy: "cache-and-network" });
  const kind = data?.entity.kind;
  const choices = (data?.protocols ?? []).flatMap((protocol) =>
    protocol.roles.filter((role) => kind && canPlay(role, kind)).map((role) => ({ protocol, role })),
  );
  return (
    <>
      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
        {kind ? `What was done to this ${kind.label}?` : "What was done?"}
      </DropdownMenuLabel>
      {error && <ErrorNote error={error} title="Couldn't load the protocols" />}
      {!data && loading && <div className="px-2 py-1.5 text-sm text-muted-foreground">Loading protocols…</div>}
      {choices.map(({ protocol, role }) => {
        const Icon = roleIcon(role);
        return (
          <DropdownMenuItem
            key={`${protocol.id}:${role.key}`}
            className="gap-2"
            onSelect={() => openDialog("recordevent", { protocol: protocol.id, entity, role: role.key }, { size: "large" })}
          >
            <Icon className="size-4 text-muted-foreground" />
            <span className="truncate font-medium">{protocol.name}</span>
            <span className="ml-auto pl-3 text-xs text-muted-foreground">as {roleName(role)}</span>
          </DropdownMenuItem>
        );
      })}
      {kind && (
        <>
          {choices.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem
            className="gap-2"
            onSelect={() => navigate(newProtocolLink(entity))}
          >
            <Plus className="size-4 text-muted-foreground" />
            New protocol…
          </DropdownMenuItem>
        </>
      )}
    </>
  );
};

/**
 * "Record event" where the events are listed: one press opens the protocols
 * this entity can take part in (once per role it can fill) and "New protocol…",
 * with no dialog in between.
 */
export const RecordEventButton = ({ entity, quiet }: { entity: string; /** In a section's heading: a small ghost button. */ quiet?: boolean }) => {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant={quiet ? "ghost" : "outline"}
          size="sm"
          className={quiet ? "h-7 text-xs text-muted-foreground" : "justify-self-start border-dashed"}
        >
          <ClipboardPlus className="mr-1.5 h-3.5 w-3.5" /> Record event <ChevronDown className="ml-1.5 h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 min-w-64 overflow-y-auto">
        {open && <Choices entity={entity} />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
