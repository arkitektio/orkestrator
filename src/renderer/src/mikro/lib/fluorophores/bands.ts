/** A window of light, in nanometres. Open where one end is null. */
export type Band = { min: number | null; max: number | null };

/** The wavelengths let through by both. */
export const overlapOf = (some: readonly Band[], others: readonly Band[]): Band[] =>
  some.flatMap((one) =>
    others.flatMap((other): Band[] => {
      const min = one.min === null ? other.min : other.min === null ? one.min : Math.max(one.min, other.min);
      const max = one.max === null ? other.max : other.max === null ? one.max : Math.min(one.max, other.max);
      return min !== null && max !== null && min >= max ? [] : [{ min, max }];
    }),
  );
