import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { MikroEntityKind } from "@/core/linkers";
import { BehaviourType, type ParameterFragment } from "../../api/graphql";
import { type AttributedEntity, hasEntityFields } from "../../forms/entity/EditEntityAttributesForm";
import { hasBehaviour } from "./behaviours";
import { Expiry } from "./Expiry";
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
export const EntityAttributes = ({ entity, history }: { entity: AttributedEntity; history: readonly Change[] }) => {
  const { openDialog } = useDialog();
  const values = (entity.attributes ?? {}) as Record<string, unknown>;
  const declared = entity.kind.attributes;
  const leftovers = Object.keys(values).filter((key) => !declared.some((spec) => spec.key === key));
  if (!hasEntityFields(entity.kind) && leftovers.length === 0) return null;
  const behaviours = { behaviours: entity.kind.behaviours ?? [] };
  const rows: [string, React.ReactNode][] = [
    ...(hasBehaviour(behaviours, BehaviourType.Expires) ? [["Expires", <Expiry key="expires" on={entity.expiresOn} />] as [string, React.ReactNode]] : []),
    ...(hasBehaviour(behaviours, BehaviourType.Carries)
      ? [
          [
            "Carries",
            (entity.carries ?? []).length ? (
              <span key="carries" className="flex flex-wrap gap-x-2">
                {(entity.carries ?? []).map((carried) => (
                  <MikroEntityKind.DetailLink key={carried.id} object={carried} className="hover:underline">
                    {carried.label}
                  </MikroEntityKind.DetailLink>
                ))}
              </span>
            ) : (
              <span key="carries" className="text-muted-foreground">—</span>
            ),
          ] as [string, React.ReactNode],
        ]
      : []),
    ...declared.map((spec): [string, React.ReactNode] => [
      labelOf(spec),
      // Its saves are already on the page, so right-click asks for nothing; the unit is in the label.
      <AttributeCell key={spec.key} entity={entity} spec={{ ...spec, unit: null }} history={history} />,
    ]),
    ...leftovers.map((key): [string, React.ReactNode] => [`${key} (no longer declared)`, text(values[key])]),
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
      <PropertyGrid columns={3} rows={rows} />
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
