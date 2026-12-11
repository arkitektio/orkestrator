import { CachedBlokLogo, type LogoTree } from "@arkitektio/bsx/logo/CachedBlokLogo";
import { type KindSymbolRefFragment, useKindSymbolTreeQuery } from "../../api/graphql";

/** mikro's kind symbols are kept apart from every other service's logos. */
export const KIND_SYMBOL_CACHE_PREFIX = "mikro-kind:";

/**
 * A kind's symbol tree, fetched only for a first drawing. Takes the
 * `mikro-kind:`-prefixed cache id. A symbol is a LOGO blok drawn against no
 * demo: it shows the kind, never one of its entities.
 */
export const useKindSymbolTree = (cacheId: string): LogoTree | null | undefined => {
  const { data, loading } = useKindSymbolTreeQuery({
    variables: { id: cacheId.slice(KIND_SYMBOL_CACHE_PREFIX.length) },
  });
  // Undefined while it comes; null once it will not (failed, or the symbol was cleared).
  if (loading && !data) return undefined;
  const symbol = data?.entityKind?.symbol;
  if (!symbol) return null;
  // A symbol is literals only: it declares no locals and reads no demo.
  return { componentTree: symbol.componentTree, resolvedLocals: [], hash: symbol.hash };
};

/** What a kind needs to be drawn by its symbol. */
export type KindWithSymbol = { id: string; symbol?: KindSymbolRefFragment | null };

/**
 * A kind's own symbol (`EntityKind.symbol`, a LOGO blok), drawn once and kept
 * under its hash like every logo: a list of kinds fetches no trees once each
 * has been drawn. Nothing when the kind has none: the caller falls back to
 * `kindIcon`.
 */
export const KindSymbol = ({ kind, className }: { kind: KindWithSymbol; className?: string }) => {
  if (!kind.symbol) return null;
  return (
    <CachedBlokLogo
      cacheId={`${KIND_SYMBOL_CACHE_PREFIX}${kind.id}`}
      hash={kind.symbol.hash}
      useTree={useKindSymbolTree}
      className={className}
    />
  );
};

export default KindSymbol;
