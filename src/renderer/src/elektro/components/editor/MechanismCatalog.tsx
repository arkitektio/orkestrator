import { ElektroGuard } from "@/elektro/api/funcs";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  ListMechanismFragment,
  MechanismParameterFragment,
  useListMechanismsQuery,
} from "../../api/graphql";
import { EditableMechanismPin } from "../../lib/modelSerialization";

/** Server mechanisms asked for at once: the picker's choices. */
const CATALOG_LIMIT = 500;

const EMPTY: ListMechanismFragment[] = [];

type Catalog = {
  /** The config's pins: name → hash. Compartments refer to mechanisms by these names. */
  pins: EditableMechanismPin[];
  /** Every mechanism known: the model's own and the server's, by hash. */
  byHash: Map<string, ListMechanismFragment>;
  /** Pin a mechanism under its name, replacing a pin of that name. */
  pin: (mechanism: ListMechanismFragment) => void;
};

const CatalogContext = createContext<Catalog>({ pins: [], byHash: new Map(), pin: () => {} });

type ProviderProps = {
  pins: EditableMechanismPin[];
  onPinsChange: (pins: EditableMechanismPin[]) => void;
  /** The mechanisms the model already pins, known without the list query. */
  seed: ListMechanismFragment[];
  children: ReactNode;
};

const CatalogProvider = ({ pins, onPinsChange, seed, listed, children }: ProviderProps & { listed: ListMechanismFragment[] }) => {
  const value = useMemo<Catalog>(() => {
    const byHash = new Map<string, ListMechanismFragment>();
    for (const m of [...seed, ...listed]) byHash.set(m.hash, m);
    return {
      pins,
      byHash,
      pin: (m) => onPinsChange([...pins.filter((p) => p.name !== m.name), { name: m.name, hash: m.hash }]),
    };
  }, [pins, onPinsChange, seed, listed]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
};

const Listed = (props: ProviderProps) => {
  const { data } = useListMechanismsQuery({ variables: { pagination: { limit: CATALOG_LIMIT } } });
  return <CatalogProvider {...props} listed={data?.mechanisms ?? EMPTY} />;
};


/**
 * The model's pins and the mechanisms behind them. Without elektro only the
 * model's own mechanisms are known, so only existing pins can be picked.
 */
export const MechanismCatalogProvider = (props: ProviderProps) => (
  <ElektroGuard fallback={<CatalogProvider {...props} listed={EMPTY} />}>
    <Listed {...props} />
  </ElektroGuard>
);

export const useMechanismCatalog = () => useContext(CatalogContext);

/** The parameters of the mechanism pinned under `name`, if it is known. */
export const usePinnedParameters = (name: string): MechanismParameterFragment[] | undefined => {
  const { pins, byHash } = useMechanismCatalog();
  const hash = pins.find((p) => p.name === name)?.hash;
  return hash ? byHash.get(hash)?.parameters : undefined;
};
