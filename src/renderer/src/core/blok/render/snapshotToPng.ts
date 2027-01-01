import { placeSnapshot, type BlokSnapshot } from "@arkitektio/bsx/preview/snapshot";

/**
 * A kept drawing (`captureSnapshot`) as a PNG: the markup in an SVG's
 * `foreignObject`, painted into a canvas. An SVG image loads nothing from
 * outside itself, so the page's styles and fonts go in as text and data, and
 * its pictures must be data already (`inlinePictures`).
 */

const XHTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";

const dataUrl = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Could not read it."));
    reader.readAsDataURL(blob);
  });
};

/** The app's fonts, each read once. */
const fonts = new Map<string, Promise<string>>();
const fontData = (url: string): Promise<string> => {
  const known = fonts.get(url);
  if (known) return known;
  const loading = dataUrl(url);
  fonts.set(url, loading);
  loading.catch(() => fonts.delete(url));
  return loading;
};

const bare = (family: string) => family.replace(/["']/g, "").trim();

/** A `@font-face` with its file inside, when the page has used that face; else nothing. */
const inlineFont = async (rule: CSSFontFaceRule, base: string): Promise<string> => {
  const property = (name: string) => rule.style.getPropertyValue(name).trim();
  const used = Array.from(document.fonts).some(
    (face) =>
      face.status === "loaded" &&
      bare(face.family) === bare(property("font-family")) &&
      (!property("unicode-range") || face.unicodeRange.replace(/\s/g, "").toLowerCase() === property("unicode-range").replace(/\s/g, "").toLowerCase()),
  );
  const file = /url\(\s*(['"]?)([^'")]+)\1\s*\)/.exec(property("src"));
  if (!used || !file) return "";
  try {
    const data = await fontData(new URL(file[2], base).href);
    return `@font-face { ${rule.style.cssText.replace(/src:[^;]*;?/, "")}; src: url("${data}"); }`;
  } catch {
    return "";
  }
};

const sheetText = async (sheet: CSSStyleSheet): Promise<string> => {
  let rules: CSSRule[];
  try {
    rules = Array.from(sheet.cssRules);
  } catch {
    // Another origin's sheet: not ours to read.
    return "";
  }
  const base = sheet.href ?? document.baseURI;
  const texts = await Promise.all(
    rules.map((rule) => {
      if (rule instanceof CSSFontFaceRule) return inlineFont(rule, base);
      if (rule instanceof CSSImportRule) return rule.styleSheet ? sheetText(rule.styleSheet) : "";
      return rule.cssText;
    }),
  );
  return texts.join("\n");
};

const pageStyles = async (): Promise<string> =>
  (await Promise.all([...Array.from(document.styleSheets), ...document.adoptedStyleSheets].map(sheetText))).join("\n");

/**
 * Every picture `drawing` shows, turned into data in place: neither a kept
 * drawing nor an SVG image loads one by its address. Returns the elements
 * whose picture could not be read (another site that does not allow it).
 */
export const inlinePictures = async (drawing: Element): Promise<Element[]> => {
  const unread: Element[] = [];
  await Promise.all(
    Array.from(drawing.querySelectorAll("img[src], image")).map(async (image) => {
      const name = image.localName === "img" ? "src" : image.hasAttribute("href") ? "href" : "xlink:href";
      const source = image.getAttribute(name);
      if (!source || /^data:/i.test(source) || (image instanceof HTMLImageElement && image.naturalWidth === 0)) return;
      try {
        image.setAttribute(name, await dataUrl(new URL(source, document.baseURI).href));
      } catch {
        unread.push(image);
      }
    }),
  );
  return unread;
};

/** The page's theme (its classes, attributes and variables) on an element standing for its root. */
const wearTheme = (element: Element) => {
  for (const { name, value } of Array.from(document.documentElement.attributes)) {
    if (name === "class" || name === "style" || name.startsWith("data-")) element.setAttribute(name, value);
  }
};

const svgOf = async ({ html, width, height }: BlokSnapshot): Promise<string> => {
  const page = document.implementation.createHTMLDocument();
  page.body.innerHTML = placeSnapshot(html, "render");
  page.body.className = document.body.className;
  page.body.setAttribute("style", `margin:0;width:${width}px;height:${height}px;min-height:0;overflow:hidden`);

  const out = document.implementation.createDocument(SVG, "svg");
  const svg = out.documentElement;
  wearTheme(svg);
  // `rem` and `:root` are this element's, as they are the page's root's.
  (svg as unknown as SVGElement).style.fontSize = getComputedStyle(document.documentElement).fontSize;
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const styles = out.createElementNS(XHTML, "style");
  styles.textContent = await pageStyles();
  const holder = out.createElementNS(SVG, "foreignObject");
  holder.setAttribute("width", "100%");
  holder.setAttribute("height", "100%");
  const root = out.createElementNS(XHTML, "html");
  wearTheme(root);
  root.append(out.importNode(page.body, true));
  holder.append(root);
  svg.append(styles, holder);
  // Characters XML has no spelling for would fail the whole picture.
  // eslint-disable-next-line no-control-regex
  return new XMLSerializer().serializeToString(out).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** `snapshot` painted at `scale` pixels per CSS pixel. */
export const snapshotToPng = async (snapshot: BlokSnapshot, scale: number): Promise<Blob> => {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await svgOf(snapshot))}`;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(snapshot.width * scale));
  canvas.height = Math.max(1, Math.round(snapshot.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("There is no canvas to paint the picture in.");
  const paint = () => {
    context.fillStyle = getComputedStyle(document.body).backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  };
  // The fonts and pictures inside are decoded on first use: the second painting has them.
  paint();
  await pause(150);
  paint();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture came out empty."))), "image/png"),
  );
};
