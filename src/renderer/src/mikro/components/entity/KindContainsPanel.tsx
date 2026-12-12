import { useHasRoles } from "@/core/connection/roles";
import { useDialog } from "@/core/dialogs/registry";
import { MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Pencil, Plus } from "lucide-react";
import { type DetailEntityKindFragment, KindCategory, RuleMode } from "../../api/graphql";
import { Chip, Panel } from "../knowledge/parts";
import { CURATOR_ROLES } from "./features";
import { KindTile } from "./kindIcons";

/** The structure kinds it holds, each a link by its symbol (also the kind page's Info row). */
export const KindContainsList = ({ kind }: { kind: Pick<DetailEntityKindFragment, "contains"> }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
    {kind.contains.map((contained) => (
      <li key={contained.id}>
        <MikroEntityKind.DetailLink object={contained} className="inline-flex items-center gap-1.5 hover:underline">
          <KindTile kind={contained} size="sm" />
          {contained.label}
        </MikroEntityKind.DetailLink>
      </li>
    ))}
  </ul>
);

/**
 * On the schema page: the structure kinds a kind's things may hold (a hippocampal slice: neurons,
 * astrocytes), each by its symbol. Where one of its things is imaged, their
 * features are offered first (SUGGESTION) or alone (RULE: nothing else may be
 * part of it). Nothing while none is declared and the viewer cannot declare one.
 */
export const KindContainsPanel = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const { openDialog } = useDialog();
  const curator = useHasRoles(CURATOR_ROLES);
  if (kind.category === KindCategory.Reagent) return null;
  if (kind.contains.length === 0 && !curator) return null;
  const rule = kind.containsMode === RuleMode.Rule;
  return (
    <Panel
      title="Contains"
      count={kind.contains.length || undefined}
      actions={
        curator && (
          <Button variant="ghost" size="sm" className="h-7" onClick={() => openDialog("editkindcontains", { kind })}>
            {kind.contains.length > 0 ? <Pencil className="mr-1 h-3 w-3" /> : <Plus className="mr-1 h-3 w-3" />}
            {kind.contains.length > 0 ? "Edit" : "Declare"}
          </Button>
        )
      }
    >
      {kind.contains.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Say which structures a {kind.label} holds (neurons, nuclei): their features are then offered first wherever one is imaged.
        </p>
      ) : (
        <div className="grid gap-2">
          <KindContainsList kind={kind} />
          <span>
            <Chip>{rule ? "only these: nothing else may be part of it" : "offered first, others allowed"}</Chip>
          </span>
        </div>
      )}
    </Panel>
  );
};
