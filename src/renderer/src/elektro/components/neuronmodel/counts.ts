import { DetailNeuronModelFragment } from "../../api/graphql";

type Config = DetailNeuronModelFragment["config"];
type Ion = Config["ions"][number];

/** Every value a fit may change, as (key, label, bounds). */
export const trainableValues = (config: Config) => {
  const ions = (ions: Ion[], where: string) =>
    ions.flatMap((ion) =>
      ion.trainables.map((t) => ({
        key: `${where}:${ion.ion}:${t.field}`,
        label: `${where} · ${ion.ion} ${t.field.toLowerCase()}`,
        bounds: t.bounds,
      })),
    );
  return [
    ...config.trainables.map((t) => ({
      key: `model:${t.field}`,
      label: `model · ${t.field.toLowerCase()}`,
      bounds: t.bounds,
    })),
    ...ions(config.ions, "model"),
    ...config.mechanismParams
      .filter((p) => p.trainable)
      .map((p) => ({
        key: `model:${p.mechanism}.${p.param}`,
        label: `model · ${p.mechanism}.${p.param}`,
        bounds: p.bounds,
      })),
    ...config.cells.flatMap((cell) => [
      ...cell.biophysics.compartments.flatMap((compartment) => [
        ...compartment.sectionParams
          .filter((param) => param.trainable)
          .map((param) => ({
            key: `${compartment.id}:${param.mechanism}.${param.param}`,
            label: `${compartment.id} · ${param.mechanism}.${param.param}`,
            bounds: param.bounds,
          })),
        ...ions(compartment.ions, compartment.id),
      ]),
      ...cell.topology.sections.flatMap((section) =>
        section.trainables.map((t) => ({
          key: `${section.id}:${t.field}`,
          label: `${section.id} · ${t.field.toLowerCase()}`,
          bounds: t.bounds,
        })),
      ),
    ]),
  ];
};

/**
 * How big the model is, in the units the page talks about. Computed once per
 * render of whoever asks (the sidebar, the title overlay); the fragment is
 * small enough that memoising would cost more than the sums.
 */
export const neuronModelCounts = (model: DetailNeuronModelFragment) => {
  const { config } = model;
  return {
    cells: config.cells.length,
    sections: config.cells.reduce(
      (sum, cell) => sum + cell.topology.sections.length,
      0,
    ),
    compartments: config.cells.reduce(
      (sum, cell) => sum + cell.biophysics.compartments.length,
      0,
    ),
    mechanisms: config.mechanisms.length,
    inputs: config.inputs.length,
    trainable: trainableValues(config).length,
  };
};
