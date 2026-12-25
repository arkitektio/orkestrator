import { useEffect } from "react";
import { create } from "zustand";
import type { FluorophoreSpectrum } from "../../../../../main/fpbase/protocol";

/** The whole spectra fetched from FPbase so far, by accession: main keeps them on this computer. */
type Kept = {
  spectra: ReadonlyMap<string, FluorophoreSpectrum>;
  asked: boolean;
  load: () => void;
  fetch: (accession: string) => Promise<FluorophoreSpectrum>;
};

/** Null outside the desktop app: FPbase answers no other website's pages. */
export const fpbase = () => window.api?.fpbase ?? null;

const withThese = (had: Kept["spectra"], more: readonly FluorophoreSpectrum[]) =>
  new Map([...had, ...more.map((one) => [one.accession, one] as const)]);

const useStore = create<Kept>((set, get) => ({
  spectra: new Map(),
  asked: false,
  load: () => {
    if (get().asked) return;
    set({ asked: true });
    fpbase()
      ?.kept()
      .then((kept) => set(({ spectra }) => ({ spectra: withThese(spectra, kept) })))
      .catch((error) => console.warn("[fpbase] could not read the kept spectra", error));
  },
  fetch: async (accession) => {
    const api = fpbase();
    if (!api) throw new Error("Getting a spectrum needs the desktop app.");
    const spectrum = await api.fetch(accession);
    set(({ spectra }) => ({ spectra: withThese(spectra, [spectrum]) }));
    return spectrum;
  },
}));

export const useKeptSpectra = () => {
  const { spectra, load, fetch } = useStore();
  useEffect(load, [load]);
  return { spectra, fetch };
};
