// Sanity checks for the theme and release metadata.
import * as fs from "node:fs";
import * as path from "node:path";

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface Theme {
  name: string;
  colors: Record<string, unknown>;
}

interface Manifest {
  version: string;
  icon?: string;
  contributes?: { themes?: { label: string; path: string }[] };
}

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as Manifest;
const errors: string[] = [];
const fail = (msg: string): void => {
  errors.push(msg);
};

// Returns the index just past the string literal that starts at `start`.
function endOfString(text: string, start: number): number {
  let j = start + 1;
  while (j < text.length && text.charAt(j) !== '"') j += text.charAt(j) === "\\" ? 2 : 1;
  return j + 1;
}

// VS Code accepts comments and trailing commas in theme files (JSONC), so strip both
// before parsing. String contents are left untouched.
function stripJsonc(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; ) {
    const ch = text.charAt(i);
    if (ch === '"') {
      const end = endOfString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (ch === "/" && text.charAt(i + 1) === "/") {
      while (i < text.length && text.charAt(i) !== "\n") i++;
    } else if (ch === "/" && text.charAt(i + 1) === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else {
      out += ch;
      i++;
    }
  }
  // Drop commas that directly precede a closing bracket (string-aware).
  let res = "";
  for (let i = 0; i < out.length; ) {
    const ch = out.charAt(i);
    if (ch === '"') {
      const end = endOfString(out, i);
      res += out.slice(i, end);
      i = end;
    } else if (ch === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out.charAt(j))) j++;
      const next = out.charAt(j);
      if (next !== "}" && next !== "]") res += ch;
      i++;
    } else {
      res += ch;
      i++;
    }
  }
  return res;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

// 1. Every contributed theme parses and has a colors block.
const themes: Theme[] = [];
for (const t of pkg.contributes?.themes ?? []) {
  const file = path.join(root, t.path);
  let doc: unknown;
  try {
    doc = JSON.parse(stripJsonc(fs.readFileSync(file, "utf8")));
  } catch (e) {
    fail(`${t.path}: invalid JSON (${e instanceof Error ? e.message : String(e)})`);
    continue;
  }
  if (isRecord(doc) && isRecord(doc.colors)) {
    themes.push({ name: t.label, colors: doc.colors });
  } else {
    fail(`${t.path}: missing "colors" block`);
    themes.push({ name: t.label, colors: {} });
  }
}

// Color helpers: #rgb, #rgba, #rrggbb, #rrggbbaa. Returns null for anything else.
function parse(hex: unknown): Rgba | null {
  if (typeof hex !== "string" || !/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i: number): number => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
}

function over(fg: Rgba, bg: Rgba): Rgba {
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

function luminance({ r, g, b }: Rgba): number {
  const f = (c: number): number => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// Backgrounds that VS Code draws over text; opaque values hide content.
const MUST_BE_TRANSPARENT = [
  "editor.findMatchBackground",
  "editor.findMatchHighlightBackground",
  "editor.foldBackground",
  "editor.hoverHighlightBackground",
  "editor.inactiveSelectionBackground",
  "editor.lineHighlightBackground",
  "editor.rangeHighlightBackground",
  "editor.selectionBackground",
  "editor.selectionHighlightBackground",
  "editor.snippetTabstopHighlightBackground",
  "editor.wordHighlightBackground",
  "editor.wordHighlightStrongBackground",
  "editorBracketMatch.background",
  "editorGroup.dropBackground",
];
const ANSI = ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"].flatMap((c) => [
  `terminal.ansi${c}`,
  `terminal.ansiBright${c}`,
]);
// [background token, foreground token] for each list row state.
const ROW_STATES: [string, string][] = [
  ["list.activeSelectionBackground", "list.activeSelectionForeground"],
  ["list.hoverBackground", "list.hoverForeground"],
  ["list.inactiveSelectionBackground", "list.inactiveSelectionForeground"],
];
const MIN_ROW_CONTRAST = 4.0; // red git status on the selected row is 4.1:1

for (const { name, colors } of themes) {
  const at = (msg: string): void => fail(`[${name}] ${msg}`);
  // Parsed color for a key, or null if it is absent or invalid (invalid ones are reported below).
  const color = (key: string): Rgba | null => parse(colors[key]);

  // Every value must be a valid hex color; report typos instead of skipping them silently.
  for (const [key, value] of Object.entries(colors)) {
    if (parse(value) === null) {
      at(`${key} has an invalid color (${JSON.stringify(value)}); use 3, 4, 6 or 8 hex digits`);
    }
  }

  for (const key of [...MUST_BE_TRANSPARENT, "editorUnnecessaryCode.opacity"]) {
    const c = color(key);
    if (c && c.a >= 1) at(`${key} is opaque (${String(colors[key])}); use a value with alpha`);
  }

  for (const key of ANSI) if (!colors[key]) at(`${key} is not defined`);

  // Text on list rows, including git decoration colors, which override the row foreground.
  const base = color("sideBar.background") ?? color("editor.background");
  if (!base) {
    at("sideBar.background or editor.background must be a valid color to check row contrast");
    continue;
  }
  const decorations = Object.keys(colors)
    .filter((k) => k.startsWith("gitDecoration."))
    .concat("list.errorForeground", "list.warningForeground");
  for (const [bgKey, fgKey] of ROW_STATES) {
    const rowBg = color(bgKey);
    if (!rowBg) continue;
    const bg = over(rowBg, base);
    for (const k of new Set([fgKey, ...decorations])) {
      const fg = color(k);
      if (!fg) continue;
      const r = contrast(over(fg, bg), bg);
      if (r < MIN_ROW_CONTRAST) at(`${k} on ${bgKey} has contrast ${r.toFixed(2)}:1 (min ${MIN_ROW_CONTRAST}:1)`);
    }
  }
}

// 2. Version is consistent with the changelog.
const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
if (!new RegExp(`^## \\[${pkg.version.replace(/\./g, "\\.")}\\]`, "m").test(changelog)) {
  fail(`CHANGELOG.md has no "## [${pkg.version}]" entry`);
}

// 3. Files referenced by the manifest exist.
for (const f of [pkg.icon, "README.md", "LICENSE"]) {
  if (f && !fs.existsSync(path.join(root, f))) fail(`${f} is missing`);
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`✓ ${themes.length} theme(s) and release metadata OK`);
