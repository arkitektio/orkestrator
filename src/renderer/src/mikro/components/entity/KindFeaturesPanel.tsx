import { RoleGuard } from "@/core/connection/roles";
import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { Pencil, Plus } from "lucide-react";
import { type DetailEntityKindFragment, FeatureCardinality, type KindFeatureFragment } from "../../api/graphql";
import { Chip, Panel } from "../knowledge/parts";
import { CURATOR_ROLES, featureLabel, presetsOf, SHAPE_PRESETS } from "./features";

/** What may be the feature, in words: "Point", "Region · Mask label", "anything". */
const takes = (feature: KindFeatureFragment): string => {
  if (feature.linkables.length === 0) return "anything";
  const { presets, identifiers, kept } = presetsOf(feature.linkables);
  return [
    ...SHAPE_PRESETS.filter((preset) => presets.includes(preset.value)).map((preset) => preset.label),
    ...identifiers,
    ...kept.map((linkable) => `${linkable.identifier} (narrowed)`),
  ].join(" · ");
};

/** The parts a link to this kind can name, `general` first; curators edit them. */
export const KindFeaturesPanel = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const { openDialog } = useDialog();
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
              <span className="font-medium">{featureLabel(feature)}</span>
              {!feature.general && <span className="font-mono text-xs text-muted-foreground">{feature.key}</span>}
              {feature.cardinality === FeatureCardinality.One && <Chip>one per entity</Chip>}
              <span className="text-xs text-muted-foreground">takes {takes(feature)}</span>
            </span>
            {feature.description && <span className="text-xs text-muted-foreground">{feature.description}</span>}
          </li>
        ))}
      </ul>
      {kind.features.length <= 1 && (
        <p className="mt-2 text-xs text-muted-foreground">Only the whole thing so far. A curator can declare parts like a soma or an AIS start, so shapes and data can say which part they are.</p>
      )}
    </Panel>
  );
};
