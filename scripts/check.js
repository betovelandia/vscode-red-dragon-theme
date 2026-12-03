#!/usr/bin/env node
// Sanity checks for the theme and release metadata. No dependencies.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const errors = [];
const fail = (msg) => errors.push(msg);

// VS Code accepts comments and trailing commas in theme files (JSONC), so strip both
// before parsing. String contents are left untouched.
function stripJsonc(text) {
  let out = "";
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (ch === "/" && text[i + 1] === "*") {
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
    const ch = out[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < out.length && out[j] !== '"') j += out[j] === "\\" ? 2 : 1;
      res += out.slice(i, j + 1);
      i = j + 1;
    } else if (ch === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === "}" || out[j] === "]") i++;
      else { res += ch; i++; }
    } else {
      res += ch;
      i++;
    }
  }
  return res;
}

// 1. Every contributed theme parses and has a colors block.
const themes = (pkg.contributes?.themes ?? []).map((t) => {
  const file = path.join(root, t.path);
  let doc;
  try {
    doc = JSON.parse(stripJsonc(fs.readFileSync(file, "utf8")));
  } catch (e) {
    fail(`${t.path}: invalid JSON (${e.message})`);
    return null;
  }
  if (!doc || typeof doc.colors !== "object" || doc.colors === null || Array.isArray(doc.colors)) {
    fail(`${t.path}: missing "colors" block`);
    return { name: t.label, colors: {} };
  }
  return { name: t.label, colors: doc.colors };
}).filter(Boolean);

// Color helpers: #rgb, #rgba, #rrggbb, #rrggbbaa. Returns null for anything else.
const parse = (hex) => {
  if (typeof hex !== "string" || !/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
};
const over = (fg, bg) => ({
  r: fg.r * fg.a + bg.r * (1 - fg.a),
  g: fg.g * fg.a + bg.g * (1 - fg.a),
  b: fg.b * fg.a + bg.b * (1 - fg.a),
  a: 1,
});
const lum = ({ r, g, b }) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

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
const ANSI = ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"]
  .flatMap((c) => [`terminal.ansi${c}`, `terminal.ansiBright${c}`]);
const ROW_STATES = ["list.activeSelection", "list.hoverBackground:list.hoverForeground", "list.inactiveSelection"];
const MIN_ROW_CONTRAST = 4.0; // red git status on the selected row is 4.1:1

for (const { name, colors } of themes) {
  const at = (msg) => fail(`[${name}] ${msg}`);
  // Parsed color for a key, or null if it is absent or invalid (invalid ones are reported below).
  const color = (key) => parse(colors[key]);

  // Every value must be a valid hex color; report typos instead of skipping them silently.
  for (const [key, value] of Object.entries(colors)) {
    if (parse(value) === null) at(`${key} has an invalid color (${JSON.stringify(value)}); use 3, 4, 6 or 8 hex digits`);
  }

  for (const key of [...MUST_BE_TRANSPARENT, "editorUnnecessaryCode.opacity"]) {
    const c = color(key);
    if (c && c.a >= 1) at(`${key} is opaque (${colors[key]}); use a value with alpha`);
  }

  for (const key of ANSI) if (!colors[key]) at(`${key} is not defined`);

  // Text on list rows, including git decoration colors, which override the row foreground.
  const base = color("sideBar.background") || color("editor.background");
  if (!base) {
    at("sideBar.background or editor.background must be a valid color to check row contrast");
    continue;
  }
  const decorations = Object.keys(colors).filter((k) => k.startsWith("gitDecoration."))
    .concat("list.errorForeground", "list.warningForeground");
  for (const state of ROW_STATES) {
    const [bgKey, fgKey] = state.includes(":") ? state.split(":") : [`${state}Background`, `${state}Foreground`];
    const rowBg = color(bgKey);
    if (!rowBg) continue;
    const bg = over(rowBg, base);
    for (const k of new Set([fgKey, ...decorations])) {
      const fg = color(k);
      if (!fg) continue;
      const r = ratio(over(fg, bg), bg);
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
