import { CachedBlokLogo, type LogoTree } from "@arkitektio/bsx/logo/CachedBlokLogo";
import { useFeatureSymbolTreeQuery } from "../../api/graphql";

/** mikro's feature symbols, kept apart from kind symbols and every other service's logos. */
export const FEATURE_SYMBOL_CACHE_PREFIX = "mikro-feature:";

/** `mikro-feature:<kind id>:<feature key>`: a feature has no id of its own, it is its kind's by key. */
const cacheIdOf = (kind: string, key: string) => `${FEATURE_SYMBOL_CACHE_PREFIX}${kind}:${key}`;

const parse = (cacheId: string): { kind: string; key: string } => {
  const rest = cacheId.slice(FEATURE_SYMBOL_CACHE_PREFIX.length);
  const split = rest.indexOf(":");
  return { kind: rest.slice(0, split), key: rest.slice(split + 1) };
};

/**
 * A feature's symbol tree, fetched only for a first drawing: the kind's
 * features are asked for once, and this one is picked by key. Like a kind's
 * symbol, a LOGO blok drawn against no demo.
 */
export const useFeatureSymbolTree = (cacheId: string): LogoTree | null | undefined => {
  const { kind, key } = parse(cacheId);
  const { data, loading } = useFeatureSymbolTreeQuery({ variables: { kind } });
  // Undefined while it comes; null once it will not (failed, or the symbol was cleared).
  if (loading && !data) return undefined;
  const symbol = data?.entityKind?.features.find((feature) => feature.key === key)?.symbol;
  if (!symbol) return null;
  return { componentTree: symbol.componentTree, resolvedLocals: [], hash: symbol.hash };
};

/** What a feature needs to be drawn by its symbol. */
export type FeatureWithSymbol = { key: string; symbol?: { hash: string } | null };

/**
 * A feature's own symbol (`KindFeature.symbol`, a LOGO blok): the soma drawn as
 * a soma. Kept under its hash like every logo, so a list of features fetches no
 * trees once each has been drawn. Nothing when it has none: the caller shows
 * the feature by its name and its shapes.
 */
export const FeatureSymbol = ({ kind, feature, className }: { kind: string; feature: FeatureWithSymbol; className?: string }) => {
  if (!feature.symbol) return null;
  return (
    <CachedBlokLogo cacheId={cacheIdOf(kind, feature.key)} hash={feature.symbol.hash} useTree={useFeatureSymbolTree} className={className} />
  );
};

export default FeatureSymbol;
