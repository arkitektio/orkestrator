import { RoleGuard, useHasRoles } from "@/core/connection/roles";
import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { Pencil, Plus } from "lucide-react";
import { type DetailEntityKindFragment, FeatureCardinality } from "../../api/graphql";
import { Chip, Panel } from "../knowledge/parts";
import { CURATOR_ROLES, featureLabel, whenText } from "./features";
import { Link } from "react-router-dom";
import { FeatureSymbol } from "./FeatureSymbol";
import { kindFeatureLink } from "./links";
import { FeatureShapeSymbols } from "./shapeIcons";

/**
 * The parts a link to this kind can name, `general` first, each drawn by its
 * own symbol when it has one and with the symbols of the shapes that may mark
 * it (the annotate tools' own); curators
 * add and edit them. `quiet`: nothing at all while only the undeclared whole
 * thing is there and the viewer cannot add a feature (the kind page).
 */
export const KindFeaturesPanel = ({ kind, quiet = false }: { kind: DetailEntityKindFragment; quiet?: boolean }) => {
  const { openDialog } = useDialog();
  const curator = useHasRoles(CURATOR_ROLES);
  const declared = kind.features.some((feature) => !feature.general || feature.linkables.length > 0);
  if (quiet && !declared && !curator) return null;
  return (
    <Panel
      title="Features"
      count={kind.features.length}
      actions={
        <RoleGuard require={CURATOR_ROLES}>
          <Button variant="ghost" size="sm" className="h-7" onClick={() => openDialog("editkindfeatures", { kind, adding: true })}>
            <Plus className="mr-1 h-3 w-3" /> Add feature
          </Button>
          {kind.features.length > 1 && (
            <Button variant="ghost" size="sm" className="h-7" onClick={() => openDialog("editkindfeatures", { kind })}>
              <Pencil className="mr-1 h-3 w-3" /> Edit
            </Button>
          )}
        </RoleGuard>
      }
    >
      <ul className="grid gap-2">
        {kind.features.map((feature) => (
          <li key={feature.key} className="grid gap-0.5" style={{ paddingLeft: `${feature.key.split(".").length - 1}rem` }}>
            <span className="flex flex-wrap items-center gap-2 text-sm">
              {feature.symbol && (
                <span className="size-5 shrink-0">
                  <FeatureSymbol kind={kind.id} feature={feature} className="size-full" />
                </span>
              )}
              <Link to={kindFeatureLink(kind.id, feature.key)} className="font-medium hover:underline">
                {featureLabel(feature)}
              </Link>
              {!feature.general && <span className="font-mono text-xs text-muted-foreground">{feature.key}</span>}
              {feature.cardinality === FeatureCardinality.One && <Chip>one per entity</Chip>}
              <FeatureShapeSymbols feature={feature} className="ml-auto" />
            </span>
            {feature.description && <span className="text-xs text-muted-foreground">{feature.description}</span>}
            {whenText(feature.when) && <span className="text-xs text-muted-foreground">{whenText(feature.when)}</span>}
          </li>
        ))}
      </ul>
      {kind.features.length <= 1 && (
        <p className="mt-2 text-xs text-muted-foreground">Only the whole thing so far. A curator can declare parts like a soma or an AIS start, so shapes and data can say which part they are.</p>
      )}
    </Panel>
  );
};
