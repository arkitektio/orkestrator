import { useEffect, useState } from "react";
import type { ConformerResponse, Structure3D } from "./types";

/**
 * One shared conformer worker, started on the first 3D structure shown.
 * Results are kept per SMILES (a reagent page revisited stands at once), a
 * few dozen at most.
 */
let worker: Promise<Worker> | null = null;
let nextId = 0;
const waiting = new Map<number, (response: ConformerResponse) => void>();
const done = new Map<string, Promise<Structure3D>>();
const KEEP = 32;

const start = () =>
  (worker ??= import("./conformer.worker.ts?worker").then(({ default: ConformerWorker }) => {
    const instance = new ConformerWorker();
    instance.onmessage = ({ data }: MessageEvent<ConformerResponse>) => {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    };
    return instance;
  }));

export const conformerOf = (smiles: string): Promise<Structure3D> => {
  const known = done.get(smiles);
  if (known) return known;
  const pending = start().then(
    (instance) =>
      new Promise<Structure3D>((resolve, reject) => {
        const id = nextId++;
        waiting.set(id, (response) => ("error" in response ? reject(new Error(response.error)) : resolve(response.structure)));
        instance.postMessage({ id, smiles });
      }),
  );
  // A failure is not kept: the next look tries again.
  pending.catch(() => done.delete(smiles));
  done.set(smiles, pending);
  if (done.size > KEEP) done.delete(done.keys().next().value!);
  return pending;
};

/** A SMILES' 3D conformer; neither while it is computed. */
export const useConformer = (smiles: string) => {
  const [state, setState] = useState<{ smiles?: string; structure?: Structure3D; error?: string }>({});
  useEffect(() => {
    let live = true;
    conformerOf(smiles).then(
      (structure) => live && setState({ smiles, structure }),
      (error: unknown) => live && setState({ smiles, error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      live = false;
    };
  }, [smiles]);
  return state.smiles === smiles ? state : {};
};
