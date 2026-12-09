import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { BehaviourType, type ParameterFragment } from "../../api/graphql";
import { type AttributedEntity, hasEntityFields } from "../../forms/entity/EditEntityAttributesForm";
import { hasBehaviour, markedColumn } from "./behaviours";
import { Expiry, ExpiryHint } from "./Expiry";
import { Panel, PropertyGrid, When } from "../knowledge/parts";
import { AttributeCell } from "./AttributeCell";

type Change = { date: string; user?: { sub: string } | null; attributes: unknown };

const labelOf = (spec: ParameterFragment) => (spec.unit ? `${spec.key} (${spec.unit})` : spec.key);
const text = (value: unknown) => (typeof value === "boolean" ? (value ? "yes" : "no") : String(value));

/**
 * Its kind's attributes and its values; undeclared leftovers (a dropped
 * attribute) shown too. Double-click a value to change it, right-click it for
 * the values it held before.
 */
export const EntityAttributes = ({
  entity,
  history,
  columns = 3,
}: {
  entity: AttributedEntity;
  history: readonly Change[];
  /** 1 in a sidebar, where the page's breakpoints say nothing about the room. */
  columns?: 1 | 2 | 3;
}) => {
  const { openDialog } = useDialog();
  const values = (entity.attributes ?? {}) as Record<string, unknown>;
  const declared = entity.kind.attributes;
  const leftovers = Object.keys(values).filter((key) => !declared.some((spec) => spec.key === key));
  if (!hasEntityFields(entity.kind) && leftovers.length === 0) return null;
  const behaviours = { behaviours: entity.kind.behaviours ?? [] };
  // Its own day is in the column its kind marks, shown with the rest; the kind's day for every one shows here.
  const ownDay = markedColumn(behaviours, BehaviourType.Expires);
  const rows: [string, React.ReactNode][] = [
    ...(hasBehaviour(behaviours, BehaviourType.Expires) && !ownDay ? [["Expires", <Expiry key="expires" on={entity.expiresOn} />] as [string, React.ReactNode]] : []),
    ...declared.map((spec): [string, React.ReactNode] => [
      labelOf(spec),
      // Its saves are already on the page, so right-click asks for nothing; the unit is in the label.
      spec.key === ownDay ? (
        <span key={spec.key} className="flex flex-col leading-tight">
          <AttributeCell entity={entity} spec={{ ...spec, unit: null }} history={history} />
          <ExpiryHint on={entity.expiresOn} />
        </span>
      ) : (
        <AttributeCell key={spec.key} entity={entity} spec={{ ...spec, unit: null }} history={history} />
      ),
    ]),
    ...leftovers.map((key): [string, React.ReactNode] => [`${key} (archived)`, text(values[key])]),
  ];
  return (
    <Panel
      title="Attributes"
      actions={
        hasEntityFields(entity.kind) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => openDialog("editentityattributes", { entity }, { size: "medium" })}
          >
            Edit
          </Button>
        )
      }
    >
      <PropertyGrid columns={columns} rows={rows} />
      {history.length > 1 && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">Changed {history.length - 1} times</summary>
          <ul className="mt-2 grid gap-1">
            {[...history].reverse().map((change) => (
              <li key={change.date}>
                <When at={change.date} />
                {": "}
                {Object.entries((change.attributes ?? {}) as Record<string, unknown>)
                  .map(([key, value]) => `${key} = ${text(value)}`)
                  .join(", ") || "none"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
};
