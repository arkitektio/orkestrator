import { useContext, type ReactNode } from "react";

import { ElektroZarrStoreProvider } from "./ElektroZarrStoreProvider";
import { ElektroParquetProvider, useHasElektroParquetProvider } from "./parquetEngine";
import { ElektroZarrStoreContext } from "./zarrStore";

/**
 * The zarr store and parquet engine the trace views read from, for elektro UI
 * mounted outside the module root (a blok in a message, a dashboard, …).
 * Inside the module it adds nothing, so pages and embeds share one store and
 * one engine instead of each requesting their own grants.
 */
export const ElektroDataScope = ({ children }: { children: ReactNode }) => {
  const hasZarr = useContext(ElektroZarrStoreContext) !== null;
  const hasParquet = useHasElektroParquetProvider();

  const withParquet = hasParquet ? children : <ElektroParquetProvider>{children}</ElektroParquetProvider>;
  return hasZarr ? withParquet : <ElektroZarrStoreProvider>{withParquet}</ElektroZarrStoreProvider>;
};
