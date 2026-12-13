import { useEffect, useState } from "react";

/**
 * The app's colour tokens (`primary`, `spectrum-cyan`, `border`, …) as plain `#rrggbb`, for what
 * cannot read CSS: a WebGPU scene, a canvas, Monaco. Tokens are `oklch(...)` over `var(--brand-hue)`,
 * so they are resolved by the browser on a probe element, and read again whenever `<html>` changes
 * class or style (light/dark, the brand colour, a scene's tint).
 */

/** Any CSS colour (`oklch(...)`, a token's value) as `#rrggbb` / `#rrggbbaa`, or null. */
export const cssToHex = (() => {
  let context: CanvasRenderingContext2D | null | undefined;
  return (color: string): string | null => {
    if (context === undefined) {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      context = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!context || !color) return null;
    context.clearRect(0, 0, 1, 1);
    // An unparsable colour leaves the previous fill: start from one that reads as "none".
    context.fillStyle = "rgba(0,0,0,0)";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    if (a === 0) return null;
    const hex = (value: number) => value.toString(16).padStart(2, "0");
    return `#${hex(r)}${hex(g)}${hex(b)}${a < 255 ? hex(a) : ""}`;
  };
})();

export type TokenScope = "page" | "dark";

/**
 * The tokens as they are now. `scope: "dark"` reads them as a dark-scoped canvas sees them
 * (a `.dark` probe), whatever the page's own theme is.
 */
export const readThemeTokens = <N extends string>(
  names: readonly N[],
  scope: TokenScope = "page",
): Record<N, string | null> => {
  const probe = document.createElement("span");
  probe.style.display = "none";
  if (scope === "dark") probe.className = "dark";
  document.body.appendChild(probe);
  const tokens = {} as Record<N, string | null>;
  for (const name of names) {
    probe.style.color = "";
    probe.style.color = `var(--color-${name})`;
    tokens[name] = probe.style.color ? cssToHex(getComputedStyle(probe).color) : null;
  }
  probe.remove();
  return tokens;
};

/** Calls `onChange` (once a frame at most) whenever the theme may have changed. */
export const watchTheme = (onChange: () => void): (() => void) => {
  let frame = 0;
  const observer = new MutationObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(onChange);
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
};

const same = (a: Record<string, string | null>, b: Record<string, string | null>) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

/**
 * The tokens, kept current. Pass a stable (module-level) `names` array: the answer is one object
 * that changes identity only when a colour does.
 */
export const useThemeTokens = <N extends string>(names: readonly N[], scope: TokenScope = "page") => {
  const [tokens, setTokens] = useState(() => readThemeTokens(names, scope));
  useEffect(() => {
    const read = () => setTokens((current) => {
      const next = readThemeTokens(names, scope);
      return same(current, next) ? current : next;
    });
    read();
    return watchTheme(read);
  }, [names, scope]);
  return tokens;
};
