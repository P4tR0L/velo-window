/**
 * Token contrast of the planner's map markers and route line against light map tiles.
 *
 * Assumed outside source: `#f2efe9` is the land colour of the OpenStreetMap standard layer
 * (background knowledge, not measured in this repo). This test checks token values against that
 * one literal colour. It does not check the real basemap, a screenshot or a rendered page.
 *
 * Every expected token name and floor below is a literal in this file; none is read from the
 * component's own constants. The WCAG 2.x relative-luminance formula is written out here.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vitest";

const REPO_ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");

/** OSM standard-layer land colour. Assumed, not measured here. */
const LAND = "#f2efe9";

/** WCAG 2.x minimum for non-text graphics. */
const NON_TEXT_TARGET = 3;

function readRepoFile(relativePath: string): string {
  return readFileSync(resolve(REPO_ROOT, relativePath), "utf8");
}

/** The `--name: value` declarations inside the `.dark { ... }` block of global.css. */
function darkTokens(css: string): Map<string, string> {
  const block = /^\.dark\s*\{([^}]*)\}/m.exec(css);
  assert.ok(block, "global.css has no `.dark { ... }` block at the start of a line");

  const tokens = new Map<string, string>();
  for (const declaration of block[1].split(";")) {
    const parts = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(declaration);
    if (parts) tokens.set(parts[1], parts[2]);
  }
  assert.ok(tokens.size > 0, "the `.dark` block in global.css declares no custom properties");
  return tokens;
}

function hexOf(tokens: Map<string, string>, token: string): string {
  const value = tokens.get(`--${token}`);
  assert.ok(value !== undefined, `--${token} is not declared in the .dark block of global.css`);
  assert.match(value, /^#[0-9a-f]{6}$/i, `--${token} is "${value}" in .dark, expected a six-digit hex colour`);
  return value;
}

/** WCAG 2.x relative luminance of a six-digit hex colour. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG 2.x contrast ratio, from 1 (identical) to 21 (black on white). */
function contrastRatio(first: string, second: string): number {
  const light = Math.max(luminance(first), luminance(second));
  const dark = Math.min(luminance(first), luminance(second));
  return (light + 0.05) / (dark + 0.05);
}

interface MarkerRow {
  name: string;
  /** Token name without the leading `--`, as it must be spelled in the `.dark` block. */
  token: string;
  /** Lowest contrast ratio against the land colour this element may have. */
  floor: number;
  /** Exact text `RoutePicker.tsx` must contain to paint this element with that token. */
  usage: string;
}

const rows: MarkerRow[] = [
  // Start is the lilac `--primary` fill (#d0bcff), 1.49:1 on land today, so only a floor just under today's value can be pinned
  // known gap: 1.49:1 today, target 3:1; raise the floor when the colour is fixed
  {
    name: "Start fill (--primary) keeps at least its pinned 1.4:1 on light tiles",
    token: "primary",
    floor: 1.4,
    usage: 'Start: "var(--primary)"',
  },
  // Turnaround is the dark purple `--primary-foreground` fill (#381e72), 11.46:1 on land, so a 3:1 floor for graphics holds with room
  {
    name: "Turnaround fill (--primary-foreground) stays at or above 3:1 on light tiles",
    token: "primary-foreground",
    floor: NON_TEXT_TARGET,
    usage: 'Turnaround: "var(--primary-foreground)"',
  },
  // The 2px border on both markers is the pale `--foreground` (#e6e0e9), 1.13:1 on land, so it is pinned just under today's value
  {
    name: "Marker border (--foreground) keeps at least its pinned 1.1:1 on light tiles",
    token: "foreground",
    floor: 1.1,
    usage: "border:2px solid var(--foreground)",
  },
  // The dashed route line is the deep `--secondary` stroke (#4f378b), 8.13:1 on land, so a 3:1 floor for graphics holds with room
  {
    name: "Route line (--secondary) stays at or above 3:1 on light tiles",
    token: "secondary",
    floor: NON_TEXT_TARGET,
    usage: 'color: "var(--secondary)"',
  },
];

describe("contrast helper", () => {
  // Black on white is the WCAG maximum: (1 + 0.05) / (0 + 0.05) = 21
  it("gives 21:1 for black on white", () => {
    assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 1e-9);
  });

  // The same colour on itself has no contrast: (L + 0.05) / (L + 0.05) = 1
  it("gives 1:1 for white on white", () => {
    assert.equal(contrastRatio("#ffffff", "#ffffff"), 1);
  });
});

describe("planner marker and route-line tokens on light tiles", () => {
  const dark = darkTokens(readRepoFile("src/styles/global.css"));

  it.each(rows)("$name", (row) => {
    const ratio = contrastRatio(hexOf(dark, row.token), LAND);
    assert.ok(
      ratio >= row.floor,
      `--${row.token} (${hexOf(dark, row.token)}) is ${ratio.toFixed(2)}:1 on ${LAND}, below its floor of ${row.floor}:1`,
    );
  });

  // The rows that carry the 3:1 target are the ones a regression must not pull under it
  it("has two rows held to the 3:1 target, Turnaround fill and route line", () => {
    const targeted = rows.filter((row) => row.floor === NON_TEXT_TARGET).map((row) => row.token);
    assert.deepEqual(targeted, ["primary-foreground", "secondary"]);
  });
});

describe("RoutePicker token usage", () => {
  const picker = readRepoFile("src/components/ride-search/RoutePicker.tsx");
  const dark = darkTokens(readRepoFile("src/styles/global.css"));

  // Each element must be painted by the token its table row names, spelled exactly so
  it.each(rows)("paints $name with the token in its row", (row) => {
    assert.ok(row.usage.includes(`var(--${row.token})`), `row usage "${row.usage}" does not name --${row.token}`);
    assert.ok(picker.includes(row.usage), `RoutePicker.tsx no longer contains \`${row.usage}\``);
  });

  // The route line is also stroked from CSS, which overrides the SVG attribute Leaflet writes
  it("strokes the .route-line class with --secondary in global.css", () => {
    assert.match(
      readRepoFile("src/styles/global.css"),
      /\.route-line\s*\{[^}]*stroke:\s*var\(--secondary\)\s*;?[^}]*\}/,
    );
  });

  // A renamed or removed token makes `var(--x)` resolve to nothing, so the marker or line paints no colour
  it("resolves every var(--token) it uses in the .dark block", () => {
    const used = [...picker.matchAll(/var\(--([\w-]+)\)/g)].map((match) => match[1]);
    assert.ok(used.length >= rows.length, `found only ${used.length} var(--token) uses in RoutePicker.tsx`);
    for (const token of used) {
      assert.ok(dark.has(`--${token}`), `RoutePicker.tsx uses var(--${token}), which the .dark block does not declare`);
    }
  });
});
