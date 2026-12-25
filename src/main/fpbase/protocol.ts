/**
 * FPbase (https://www.fpbase.org), a public database of what dyes and
 * fluorescent proteins absorb and emit. Asked from main because it answers no
 * other website's pages (CORS), and only when somebody asks for it: a dye's
 * name is all that is ever sent. What was fetched is kept on this computer.
 *
 * No runtime dependencies, so the preload and the renderer can import it.
 */

export const FPBASE_SEARCH_CHANNEL = "fpbase:search";
export const FPBASE_FETCH_CHANNEL = "fpbase:fetch";
export const FPBASE_KEPT_CHANNEL = "fpbase:kept";

/** `[nanometre, how much]`, rising in wavelength. */
export type Curve = [number, number][];

/** What a fluorophore absorbs and what it emits, whole. */
export type FluorophoreSpectrum = {
  /** As mikro writes it on a kind: `egfp`, or `dye/dapi-default`. */
  accession: string;
  name: string;
  excitation: Curve;
  emission: Curve;
};

export type FpbaseEntry = {
  accession: string;
  name: string;
  kind: "dye" | "protein";
  /** Its peaks, in nanometres. */
  excitation: number | null;
  emission: number | null;
};
