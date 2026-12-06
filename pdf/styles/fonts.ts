import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Brand fonts embedded in the PDF HTML as data: URIs, so reports look like the app (Plus Jakarta Sans for display,
 * Noto Sans for body) on any machine: the worker renders offline and Chromium's header/footer templates can't load
 * URLs. Files come from the @fontsource packages (OFL-licensed).
 */

/** Body text (app: Noto Sans). Later entries are fallbacks for characters outside the embedded subsets. */
export const PDF_FONT_BODY = `"DocuMax Body", "Noto Sans", "Helvetica Neue", Helvetica, Arial, "Liberation Sans", "DejaVu Sans", sans-serif`;
/** Headings, figures and the organization name (app: Plus Jakarta Sans). */
export const PDF_FONT_DISPLAY = `"DocuMax Display", ${PDF_FONT_BODY}`;

type Subset = "latin" | "latin-ext";

interface Face {
  family: "DocuMax Body" | "DocuMax Display";
  pkg: "noto-sans" | "plus-jakarta-sans";
  weight: 400 | 700 | 800;
}

const BODY_400: Face = { family: "DocuMax Body", pkg: "noto-sans", weight: 400 };
const BODY_700: Face = { family: "DocuMax Body", pkg: "noto-sans", weight: 700 };
const DISPLAY_800: Face = { family: "DocuMax Display", pkg: "plus-jakarta-sans", weight: 800 };

const fontsDir = (pkg: Face["pkg"]) => path.join(process.cwd(), "node_modules/@fontsource", pkg);

/** The unicode-range fontsource declares for a subset, so Chromium only uses the face for characters it has. */
function unicodeRange(face: Face, subset: Subset): string {
  const css = readFileSync(path.join(fontsDir(face.pkg), `${face.weight}.css`), "utf8");
  const block = css
    .split("@font-face")
    .find((b) => b.includes(`${face.pkg}-${subset}-${face.weight}-normal.woff2`));
  const range = block?.match(/unicode-range:\s*([^;]+);/)?.[1];
  if (!range) throw new Error(`No ${subset} range for ${face.pkg} ${face.weight}`);
  return range.trim();
}

function fontFace(face: Face, subset: Subset): string {
  const file = path.join(fontsDir(face.pkg), "files", `${face.pkg}-${subset}-${face.weight}-normal.woff2`);
  const data = readFileSync(file).toString("base64");
  return `@font-face{font-family:"${face.family}";font-style:normal;font-weight:${face.weight};font-display:block;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${unicodeRange(face, subset)}}`;
}

const cache = new Map<string, string>();

function faces(key: string, list: Face[], subsets: Subset[]): string {
  let css = cache.get(key);
  if (css === undefined) {
    css = list.flatMap((face) => subsets.map((subset) => fontFace(face, subset))).join("");
    cache.set(key, css);
  }
  return css;
}

/** Every face the report body uses, Latin + Latin Extended (accented supplier names, most currency symbols). */
export const reportFontCss = () => faces("report", [BODY_400, BODY_700, DISPLAY_800], ["latin", "latin-ext"]);

/** The page header: org name (display) and report title / labels (body bold). Kept small: it is repeated per page. */
export const headerFontCss = () => faces("header", [BODY_700, DISPLAY_800], ["latin"]);

/** The page footer: regular body text only. */
export const footerFontCss = () => faces("footer", [BODY_400], ["latin"]);
