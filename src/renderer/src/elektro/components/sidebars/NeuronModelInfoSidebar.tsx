import { Badge } from "@/core/ui/badge";
import { ElektroCell, ElektroMechanism, ElektroModelCollection } from "@/core/linkers";
import { DetailNeuronModelFragment } from "../../api/graphql";
import { shortHash } from "../../lib/mechanisms";
import HistoryCard from "../cards/HistoryCard";
import SessionCard from "../cards/SessionCard";
import { formatQuantityText } from "@/core/util/units";
import { boundsFit, mechanismGroups, sectionParamRow, temperatureText } from "../neuronmodel/biophysics";
import { FitRange, MechanismChips } from "../neuronmodel/BiophysicsParts";
import { compartmentIds, compartmentSwatch, compartmentTokens } from "../morphology/model/colouring";
import { neuronModelCounts, trainableValues } from "../neuronmodel/counts";
import { Fact, SectionHeader } from "./sidebarParts";

/**
 * Everything about the model that is not the picture: the name, the global
 * biophysics it runs under, what it is built from, the mechanisms it pins,
 * how it differs from its collections, the sessions it was run in, and
 * how it has been edited since.
 *
 * Mirrors `mikro`'s `DatasetInfoSidebar`: the page's content area is the
 * 3D viewport, so the prose and the facts move off the canvas into one Info
 * tab rather than a column that eats a quarter of the picture.
 */
export const NeuronModelInfoSidebar = ({
  model,
}: {
  model: DetailNeuronModelFragment;
}) => {
  const { config } = model;
  const counts = neuronModelCounts(model);
  const sectionsIn = new Map<string, number>();
  for (const cell of config.cells) {
    for (const section of cell.topology.sections) {
      if (section.category) sectionsIn.set(section.category, (sectionsIn.get(section.category) ?? 0) + 1);
    }
  }
  const compartments = config.cells.flatMap((cell) => cell.biophysics.compartments);
  const palette = compartmentTokens(compartmentIds(config.cells));
  const pinned = (name: string) => {
    const pin = config.mechanisms.find((m) => m.name === name);
    return pin ? model.mechanisms.find((m) => m.hash === pin.hash) : undefined;
  };
  // Every value a fit may move (`trainableValues`); a compartment's mechanism
  // parameter also says its value now and where it sits in its range.
  const paramRows = new Map<string, ReturnType<typeof sectionParamRow>>(
    compartments.flatMap((compartment) =>
      compartment.sectionParams
        .filter((param) => param.trainable)
        .map((param) => [
          `${compartment.id}:${param.mechanism}.${param.param}`,
          sectionParamRow(param, pinned(param.mechanism)),
        ] as const),
    ),
  );
  const trainable = trainableValues(config).map(({ key, label, bounds }) => {
    const row = paramRows.get(key);
    return {
      key,
      label,
      value: row?.value,
      description: row?.description,
      fit: row?.fit ?? (bounds ? boundsFit(bounds) : undefined),
    };
  });

  return (
    <div className="flex flex-col gap-4 overflow-y-auto p-4">
      <div className="flex flex-col gap-1">
        {/* `break-all` like the title overlay: a model name is often one long
            token, and the rail is narrow. The description is prose and wraps at
            spaces as usual. */}
        <h2 className="break-all text-lg font-semibold">{model.name}</h2>
        {model.description && (
          <p className="text-sm text-muted-foreground">{model.description}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold">Globals</div>
        {/* Quantities arrive as wire strings ("-65 mV"): the value is the
            author's, only its spelling is made readable (no re-unit). */}
        <Fact label="Temperature" value={temperatureText(config.temperature)} />
        <Fact label="V init" value={formatQuantityText(config.vInit)} />
        <Fact label="Ra" value={config.ra && formatQuantityText(config.ra)} />
        <Fact label="Cm" value={config.cm && formatQuantityText(config.cm)} />
        <Fact label="Label" value={config.label} />
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold">Structure</div>
        <Fact label="Cells" value={counts.cells} />
        <Fact label="Sections" value={counts.sections} />
        <Fact label="Compartments" value={counts.compartments} />
        {counts.inputs > 0 && <Fact label="Input ports" value={counts.inputs} />}
      </div>

      {/* Each cell opens zoomed in on its own page. */}
      {config.cells.some((cell) => cell.compoundId) && (
        <div className="flex flex-col gap-1">
          <SectionHeader title="Cells" count={config.cells.length} />
          {config.cells.map((cell) => (
            <div key={cell.id} className="flex items-baseline justify-between gap-2 text-xs">
              {cell.compoundId ? (
                <ElektroCell.DetailLink
                  object={{ id: cell.compoundId }}
                  className="min-w-0 truncate font-mono hover:underline"
                >
                  {cell.id}
                </ElektroCell.DetailLink>
              ) : (
                <span className="min-w-0 truncate font-mono">{cell.id}</span>
              )}
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {cell.topology.sections.length} sections
              </span>
            </div>
          ))}
        </div>
      )}

      {config.ions.length > 0 && (
        <div className="flex flex-col gap-1">
          <SectionHeader title="Ions" count={config.ions.length} />
          <div className="flex flex-row flex-wrap gap-1">
            {config.ions.map((ion) => (
              <Badge
                key={ion.ion}
                variant="secondary"
                className="gap-1 px-1.5 py-0 font-mono text-[0.625rem] font-normal"
                title={
                  ion.reversalPotential
                    ? `Reversal potential ${formatQuantityText(ion.reversalPotential)}`
                    : undefined
                }
              >
                {ion.ion}
                {ion.reversalPotential && (
                  <span className="text-muted-foreground">{formatQuantityText(ion.reversalPotential)}</span>
                )}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* The exact definitions the pins name, each a chip to its page; the
          pinned hash is the tooltip. */}
      {config.mechanisms.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <SectionHeader title="Mechanisms" count={config.mechanisms.length} />
          <div className="flex flex-wrap gap-1">
            {config.mechanisms.map((pin) => {
              const mechanism = model.mechanisms.find((m) => m.hash === pin.hash);
              const title = `${mechanism?.description ? `${mechanism.description} · ` : ""}pinned ${shortHash(pin.hash)}`;
              const chip = "rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px]";
              return mechanism ? (
                <ElektroMechanism.DetailLink
                  key={pin.name}
                  object={mechanism}
                  className={`${chip} transition-colors hover:bg-primary/15`}
                  title={title}
                >
                  {pin.name}
                </ElektroMechanism.DetailLink>
              ) : (
                <span key={pin.name} className={chip} title={title}>
                  {pin.name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* What runs where: each compartment, in the colour the view draws it,
          with its mechanisms. The values are a section's card's (click one). */}
      {compartments.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <SectionHeader title="Compartments" count={compartments.length} />
          {compartments.map((compartment) => (
            <div key={compartment.id} className="flex flex-col gap-1.5 text-xs">
              <div className="flex items-center gap-1.5">
                <span
                  className="size-2 shrink-0 rounded-full ring-1 ring-foreground/20"
                  style={{ backgroundColor: compartmentSwatch(palette.get(compartment.id)) }}
                />
                <span className="min-w-0 flex-1 truncate font-medium">{compartment.id}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {sectionsIn.get(compartment.id) ?? 0} {sectionsIn.get(compartment.id) === 1 ? "section" : "sections"}
                </span>
              </div>
              <div className="pl-3.5">
                {compartment.mechanisms.length === 0 ? (
                  <span className="text-muted-foreground">Passive</span>
                ) : (
                  <MechanismChips groups={mechanismGroups(compartment, config, model.mechanisms)} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* What a fit may move: the value now and where it sits in its range. */}
      {trainable.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <SectionHeader title="Trainable" count={trainable.length} />
          {trainable.map(({ key, label, value, description, fit }) => (
            <div key={key} className="flex min-w-0 flex-col gap-0.5 text-xs" title={description ?? undefined}>
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                  {label}
                </span>
                {value && <span className="shrink-0 font-mono tabular-nums">{value}</span>}
              </div>
              {fit && <FitRange fit={fit} />}
            </div>
          ))}
        </div>
      )}

      {model.comparisons.length > 0 && (
        <div className="flex flex-col gap-2">
          <SectionHeader title="Comparisons" count={model.comparisons.length} />
          {model.comparisons.map((comparison) => (
            <div
              key={comparison.collection.id}
              className="flex flex-col gap-1 rounded-md border border-border/60 p-2"
            >
              <ElektroModelCollection.DetailLink
                object={comparison.collection}
                className="text-xs font-medium"
              >
                {comparison.collection.name}
              </ElektroModelCollection.DetailLink>
              {comparison.changes.length === 0 ? (
                <span className="text-xs text-muted-foreground">
                  Identical to the collection's reference.
                </span>
              ) : (
                comparison.changes.map((change, idx) => (
                  <div key={idx} className="flex flex-col text-xs">
                    <span className="break-all font-mono text-muted-foreground">
                      {change.path.join(".")}
                    </span>
                    <span className="break-all font-mono">
                      {JSON.stringify(change.valueA)} → {JSON.stringify(change.valueB)}
                    </span>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}

      {/* One per run — a run is its clock. Nothing simulated yet is the common
          case for a fresh model, not something worth an empty section. */}
      {model.sessions.length > 0 && (
        <div className="flex flex-col gap-2">
          <SectionHeader title="Sessions" count={model.sessions.filter((s) => s.clock).length} />
          {model.sessions.map((session) => (
            <SessionCard key={session.clock?.id ?? "untimed"} session={session} />
          ))}
        </div>
      )}

      {/* No separate Provenance tab: the history sits next to the facts it
          explains, as on the dataset page. */}
      <div className="flex flex-col gap-2">
        <SectionHeader title="Provenance" count={model.provenanceEntries.length} />
        {model.provenanceEntries.length === 0 ? (
          <span className="text-xs text-muted-foreground">
            No changes recorded since it was created.
          </span>
        ) : (
          model.provenanceEntries.map((entry) => (
            <HistoryCard key={entry.id} history={entry} />
          ))
        )}
      </div>
    </div>
  );
};
