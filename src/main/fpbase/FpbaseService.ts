import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AppModule } from "../modules/AppModule";
import type { IpcTransport } from "../modules/IpcTransport";
import {
  FPBASE_FETCH_CHANNEL,
  FPBASE_KEPT_CHANNEL,
  FPBASE_SEARCH_CHANNEL,
  type Curve,
  type FluorophoreSpectrum,
  type FpbaseEntry,
} from "./protocol";

export const FPBASE_URL = "https://www.fpbase.org/graphql/";
const TIMEOUT_MS = 30_000;
const MOST_FOUND = 12;
const FILE = "fpbase-spectra.json";

export type FpbaseServiceDeps = {
  /** `app.getPath("userData")`. */
  userData: () => string;
  fetch: typeof fetch;
};

type State = {
  slug: string;
  name: string;
  exMax: number | null;
  emMax: number | null;
  spectra: { id: string; subtype: string }[];
};
type SpectrumData = { subtype: string; data: unknown };

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** What was measured as points, those that are numbers, in order. */
const curveOf = (data: unknown): Curve =>
  (Array.isArray(data) ? data : [])
    .filter(
      (point): point is [number, number] =>
        Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]),
    )
    .map(([nm, value]): [number, number] => [nm, value])
    .sort((a, b) => a[0] - b[0]);

/** Its excitation where that was measured, else its absorption, which is close to it. */
const spectrumOf = (accession: string, name: string, measured: readonly SpectrumData[]): FluorophoreSpectrum => {
  const of = (subtype: string) => curveOf(measured.find((one) => one.subtype === subtype)?.data);
  const own = of("EX");
  const excitation = own.length > 0 ? own : of("AB");
  const emission = of("EM");
  if (excitation.length === 0 && emission.length === 0) throw new Error(`FPbase has no spectrum of ${name}.`);
  return { accession, name, excitation, emission };
};

export class FpbaseService implements AppModule {
  /** The list has no search of its own, so it is fetched once per run. */
  private dyes: Promise<State[]> | null = null;
  private stored: Record<string, FluorophoreSpectrum> | null = null;

  constructor(
    private readonly transport: Pick<IpcTransport, "handleChannel">,
    private readonly deps: FpbaseServiceDeps,
  ) {}

  setup() {
    this.transport.handleChannel(FPBASE_SEARCH_CHANNEL, (_e, name: string) => this.search(name));
    this.transport.handleChannel(FPBASE_FETCH_CHANNEL, (_e, accession: string) => this.fetched(accession));
    this.transport.handleChannel(FPBASE_KEPT_CHANNEL, () => Object.values(this.kept()));
  }

  private get path() {
    return join(this.deps.userData(), FILE);
  }

  private kept(): Record<string, FluorophoreSpectrum> {
    if (this.stored) return this.stored;
    try {
      this.stored = JSON.parse(readFileSync(this.path, "utf8")) as Record<string, FluorophoreSpectrum>;
    } catch {
      this.stored = {};
    }
    return this.stored;
  }

  private async ask<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const response = await this.deps.fetch(FPBASE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`FPbase answered ${response.status}.`);
    const { data, errors } = (await response.json()) as { data?: T; errors?: { message: string }[] };
    if (!data || errors?.length) throw new Error(errors?.[0]?.message ?? "FPbase gave no answer.");
    return data;
  }

  private allDyes(): Promise<State[]> {
    this.dyes ??= this.ask<{ dyes: State[] }>("{ dyes { slug name exMax emMax spectra { id subtype } } }")
      .then(({ dyes }) => dyes)
      .catch((error) => {
        this.dyes = null;
        throw error;
      });
    return this.dyes;
  }

  /** Dyes and fluorescent proteins called this, the closest name first; only those with a spectrum. */
  async search(name: string): Promise<FpbaseEntry[]> {
    const wanted = plain(name);
    if (wanted.length < 2) return [];
    const [dyes, { allProteins }] = await Promise.all([
      this.allDyes(),
      this.ask<{ allProteins: { edges: { node: { slug: string; name: string; defaultState: State | null } }[] } }>(
        `query ($name: String!) { allProteins(name_Icontains: $name, first: 100) {
          edges { node { slug name defaultState { slug name exMax emMax spectra { id subtype } } } } } }`,
        { name: name.trim() },
      ),
    ]);
    const entry = (kind: FpbaseEntry["kind"], accession: string, called: string, state: State): FpbaseEntry => ({
      accession,
      name: called,
      kind,
      excitation: state.exMax,
      emission: state.emMax,
    });
    const found = [
      ...dyes
        .filter((dye) => dye.spectra.length > 0 && plain(dye.name).includes(wanted))
        .map((dye) => entry("dye", `dye/${dye.slug}`, dye.name, dye)),
      ...allProteins.edges.flatMap(({ node }) =>
        node.defaultState?.spectra.length ? [entry("protein", node.slug, node.name, node.defaultState)] : [],
      ),
    ];
    const isIt = (one: FpbaseEntry) => plain(one.name) === wanted;
    return found
      .sort((a, b) => Number(isIt(b)) - Number(isIt(a)) || a.name.length - b.name.length)
      .slice(0, MOST_FOUND);
  }

  /** One's whole spectrum: the kept one, else fetched and kept. */
  async fetched(accession: string): Promise<FluorophoreSpectrum> {
    const kept = this.kept()[accession];
    if (kept) return kept;
    const spectrum = accession.startsWith("dye/")
      ? await this.dye(accession)
      : await this.protein(accession);
    this.stored = { ...this.kept(), [accession]: spectrum };
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.stored));
    return spectrum;
  }

  private async dye(accession: string): Promise<FluorophoreSpectrum> {
    const dye = (await this.allDyes()).find(({ slug }) => `dye/${slug}` === accession);
    if (!dye) throw new Error(`FPbase has no ${accession}.`);
    const measured = await Promise.all(
      dye.spectra.map(({ id }) =>
        this.ask<{ spectrum: SpectrumData }>("query ($id: Int!) { spectrum(id: $id) { subtype data } }", {
          id: Number(id),
        }),
      ),
    );
    return spectrumOf(accession, dye.name, measured.map(({ spectrum }) => spectrum));
  }

  private async protein(accession: string): Promise<FluorophoreSpectrum> {
    const { protein } = await this.ask<{
      protein: { name: string; defaultState: { spectra: SpectrumData[] } | null } | null;
    }>("query ($slug: String!) { protein(slug: $slug) { name defaultState { spectra { subtype data } } } }", {
      slug: accession,
    });
    if (!protein) throw new Error(`FPbase has no ${accession}.`);
    return spectrumOf(accession, protein.name, protein.defaultState?.spectra ?? []);
  }
}
