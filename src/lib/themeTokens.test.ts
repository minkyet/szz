import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SZZ_ROOT = path.resolve(__dirname, "../..");
const INDEX_CSS_PATH = path.join(SZZ_ROOT, "src/index.css");
const TAILWIND_CONFIG_PATH = path.join(SZZ_ROOT, "tailwind.config.js");
const INDEX_HTML_PATH = path.join(SZZ_ROOT, "index.html");

type Rgb = [number, number, number];

const REQUIRED_COLOR_TOKENS = [
  "crust",
  "mantle",
  "base",
  "surface-0",
  "surface-1",
  "surface-2",
  "overlay-0",
  "overlay-1",
  "overlay-2",
  "border",
  "border-active",
  "text",
  "subtext-1",
  "subtext-0",
  "matcha",
  "matcha-text",
  "amber",
  "amber-text",
  "berry",
  "berry-text",
] as const;

const SURFACE_TOKENS = [
  "crust",
  "mantle",
  "base",
  "surface-0",
  "surface-1",
  "surface-2",
] as const;

const TEXT_TOKENS = ["text", "subtext-1", "subtext-0"] as const;
const ACCENT_TOKENS = ["matcha", "amber", "berry"] as const;

function extractCssBlock(css: string, selectorPattern: RegExp): string {
  const match = selectorPattern.exec(css);
  assert.ok(match, `Missing CSS block matching ${selectorPattern}`);
  const startBrace = css.indexOf("{", match.index);
  assert.notEqual(startBrace, -1, `Missing opening brace for ${selectorPattern}`);

  let depth = 0;
  for (let i = startBrace; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        return css.slice(startBrace + 1, i);
      }
    }
  }
  assert.fail(`Unclosed CSS block for ${selectorPattern}`);
}

function parseCssVars(blockBody: string): Map<string, string> {
  const vars = new Map<string, string>();
  const declRegex = /(--szz-[a-z0-9-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = declRegex.exec(blockBody)) !== null) {
    vars.set(match[1], match[2].trim());
  }
  return vars;
}

function resolveRgbToken(vars: Map<string, string>, token: string, seen = new Set<string>()): Rgb {
  const varName = `--szz-${token}-rgb`;
  assert.ok(!seen.has(varName), `Circular CSS variable reference for ${varName}`);
  seen.add(varName);

  const raw = vars.get(varName);
  assert.ok(raw, `Missing dual-layer RGB variable ${varName}`);

  const refMatch = /^var\(\s*--szz-([a-z0-9-]+)-rgb\s*\)$/.exec(raw);
  if (refMatch) {
    return resolveRgbToken(vars, refMatch[1], seen);
  }

  const parts = raw.split(/\s+/).map(Number);
  assert.equal(parts.length, 3, `Expected 3 space-separated RGB channels for ${varName}, got "${raw}"`);
  for (const ch of parts) {
    assert.ok(Number.isInteger(ch) && ch >= 0 && ch <= 255, `Invalid RGB channel ${ch} in ${varName}`);
  }
  return [parts[0], parts[1], parts[2]];
}

function linearizeChannel(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(linearizeChannel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: Rgb, bg: Rgb): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function alphaBlend(fg: Rgb, bg: Rgb, alpha: number): Rgb {
  return [
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  ];
}

test("index.css declares dual-layer RGB and resolved alias tokens for latte and dark themes", () => {
  const css = fs.readFileSync(INDEX_CSS_PATH, "utf8");
  const latteBlock = extractCssBlock(css, /:root,\s*:root\[data-theme="latte"\]/);
  const darkBlock = extractCssBlock(css, /:root\[data-theme="dark"\]/);

  for (const [themeName, block] of [
    ["latte", latteBlock],
    ["dark", darkBlock],
  ] as const) {
    assert.match(
      block,
      themeName === "latte" ? /color-scheme:\s*light;/ : /color-scheme:\s*dark;/,
      `${themeName} block must declare color-scheme`
    );

    const vars = parseCssVars(block);
    for (const token of REQUIRED_COLOR_TOKENS) {
      resolveRgbToken(vars, token);
      assert.equal(
        vars.get(`--szz-${token}`),
        `rgb(var(--szz-${token}-rgb))`,
        `${themeName} --szz-${token} must alias rgb(var(--szz-${token}-rgb))`
      );
    }

    assert.equal(vars.get("--szz-scrollbar-track"), "var(--szz-crust)");
    assert.equal(vars.get("--szz-scrollbar-thumb"), "var(--szz-overlay-0)");
    assert.equal(vars.get("--szz-scrollbar-thumb-hover"), "var(--szz-overlay-2)");
  }
});

test("latte and dark color tokens satisfy WCAG AA (>= 4.5:1) contrast across surfaces, CTAs, and /15 tints", () => {
  const css = fs.readFileSync(INDEX_CSS_PATH, "utf8");
  const themeBlocks = [
    ["latte", extractCssBlock(css, /:root,\s*:root\[data-theme="latte"\]/)],
    ["dark", extractCssBlock(css, /:root\[data-theme="dark"\]/)],
  ] as const;

  for (const [themeName, block] of themeBlocks) {
    const vars = parseCssVars(block);
    const getRgb = (token: string) => resolveRgbToken(vars, token);

    for (const surface of SURFACE_TOKENS) {
      const bg = getRgb(surface);
      for (const textToken of TEXT_TOKENS) {
        const fg = getRgb(textToken);
        const ratio = contrastRatio(fg, bg);
        assert.ok(
          ratio >= 4.5,
          `${themeName}: ${textToken} on ${surface} contrast ${ratio.toFixed(2)} < 4.5`
        );
      }
    }

    for (const accent of ACCENT_TOKENS) {
      const bg = getRgb(accent);
      const fg = getRgb(`${accent}-text`);
      const ctaRatio = contrastRatio(fg, bg);
      assert.ok(
        ctaRatio >= 4.5,
        `${themeName}: ${accent}-text on ${accent} contrast ${ctaRatio.toFixed(2)} < 4.5`
      );

      const primaryText = getRgb("text");
      for (const surface of SURFACE_TOKENS) {
        const tintedBg = alphaBlend(bg, getRgb(surface), 0.15);
        const textOnTint = contrastRatio(primaryText, tintedBg);
        assert.ok(
          textOnTint >= 4.5,
          `${themeName}: text on ${accent}/15 over ${surface} contrast ${textOnTint.toFixed(2)} < 4.5`
        );
      }

      for (const safeSurface of ["base", "surface-0"] as const) {
        const tintedBg = alphaBlend(bg, getRgb(safeSurface), 0.15);
        const accentOnTint = contrastRatio(bg, tintedBg);
        assert.ok(
          accentOnTint >= 4.5,
          `${themeName}: ${accent} text on ${accent}/15 over ${safeSurface} contrast ${accentOnTint.toFixed(2)} < 4.5`
        );
      }
    }
  }
});

test("index.css configures squircle progressive enhancement, focus-visible ring, reduced-motion, and removes legacy tokens", () => {
  const css = fs.readFileSync(INDEX_CSS_PATH, "utf8");

  for (const legacy of [
    "--szz-tea-cream",
    "--szz-bamboo",
    "--szz-mauve",
    "--szz-action-play-text",
    "--szz-sidebar-icon-bg",
    ".font-pixel-sm",
    "MonaS10x12",
    "-webkit-font-smoothing: none",
  ]) {
    assert.ok(!css.includes(legacy), `index.css must not contain legacy token or rule "${legacy}"`);
  }

  assert.match(css, /font-family:\s*'MonaS12'/);
  assert.match(css, /-webkit-font-smoothing:\s*antialiased;/);
  assert.match(css, /-moz-osx-font-smoothing:\s*grayscale;/);
  assert.match(css, /letter-spacing:\s*0em;/);

  assert.match(
    css,
    /:where\(a,\s*button,\s*input,\s*textarea,\s*select,\s*summary,\s*\[tabindex\]\):focus-visible\s*\{[^}]*outline:\s*2px solid rgb\(var\(--szz-matcha-rgb\)\);[^}]*outline-offset:\s*2px;/s
  );
  assert.match(
    css,
    /\[data-focus-inset\]:focus-visible\s*\{[^}]*outline-offset:\s*-2px;/s
  );

  const squircleBlock = extractCssBlock(css, /@supports\s*\(corner-shape:\s*squircle\)/);
  assert.match(squircleBlock, /\.rounded-lg\s*\{[^}]*border-radius:\s*11px;[^}]*corner-shape:\s*superellipse\(1\.5\);/s);
  assert.match(squircleBlock, /\.rounded-xl\s*\{[^}]*border-radius:\s*16px;[^}]*corner-shape:\s*superellipse\(1\.5\);/s);
  assert.match(squircleBlock, /\.rounded-2xl\s*\{[^}]*border-radius:\s*22px;[^}]*corner-shape:\s*superellipse\(1\.5\);/s);
  assert.match(squircleBlock, /\.rounded-none\s*\{[^}]*border-radius:\s*0px;[^}]*corner-shape:\s*round;/s);
  assert.match(squircleBlock, /\.rounded-full\s*\{[^}]*border-radius:\s*9999px;[^}]*corner-shape:\s*round;/s);

  const lastSquircleIndex = Math.max(
    squircleBlock.indexOf(".rounded-lg"),
    squircleBlock.indexOf(".rounded-xl"),
    squircleBlock.indexOf(".rounded-2xl")
  );
  const firstResetIndex = Math.min(
    squircleBlock.indexOf(".rounded-none"),
    squircleBlock.indexOf(".rounded-full")
  );
  assert.ok(
    firstResetIndex > lastSquircleIndex,
    ".rounded-none and .rounded-full round resets must appear at the bottom of @supports (corner-shape: squircle)"
  );

  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("tailwind.config.js uses RGB alpha color tokens, zIndex 60, clean radius grid, and omits legacy keys", async () => {
  const mod = await import(`${pathToFileURL(TAILWIND_CONFIG_PATH).href}?t=${Date.now()}`);
  const config = mod.default;
  const extend = config?.theme?.extend;
  assert.ok(extend, "tailwind.config.js must export theme.extend");

  assert.equal(extend.zIndex?.["60"], "60");
  assert.equal(extend.borderRadius, undefined, "tailwind.config.js must not override default borderRadius");

  const szzColors = extend.colors?.szz;
  assert.ok(szzColors, "theme.extend.colors.szz must exist");

  const expectedAlphaMappings: Array<[unknown, string]> = [
    [szzColors.crust, "rgb(var(--szz-crust-rgb) / <alpha-value>)"],
    [szzColors.mantle, "rgb(var(--szz-mantle-rgb) / <alpha-value>)"],
    [szzColors.base, "rgb(var(--szz-base-rgb) / <alpha-value>)"],
    [szzColors.surface?.DEFAULT, "rgb(var(--szz-surface-0-rgb) / <alpha-value>)"],
    [szzColors.surface?.[0], "rgb(var(--szz-surface-0-rgb) / <alpha-value>)"],
    [szzColors.surface?.[1], "rgb(var(--szz-surface-1-rgb) / <alpha-value>)"],
    [szzColors.surface?.[2], "rgb(var(--szz-surface-2-rgb) / <alpha-value>)"],
    [szzColors.overlay?.DEFAULT, "rgb(var(--szz-overlay-0-rgb) / <alpha-value>)"],
    [szzColors.overlay?.[0], "rgb(var(--szz-overlay-0-rgb) / <alpha-value>)"],
    [szzColors.overlay?.[1], "rgb(var(--szz-overlay-1-rgb) / <alpha-value>)"],
    [szzColors.overlay?.[2], "rgb(var(--szz-overlay-2-rgb) / <alpha-value>)"],
    [szzColors.border, "rgb(var(--szz-border-rgb) / <alpha-value>)"],
    [szzColors["border-active"], "rgb(var(--szz-border-active-rgb) / <alpha-value>)"],
    [szzColors.text, "rgb(var(--szz-text-rgb) / <alpha-value>)"],
    [szzColors.subtext?.DEFAULT, "rgb(var(--szz-subtext-1-rgb) / <alpha-value>)"],
    [szzColors.subtext?.[1], "rgb(var(--szz-subtext-1-rgb) / <alpha-value>)"],
    [szzColors.subtext?.[0], "rgb(var(--szz-subtext-0-rgb) / <alpha-value>)"],
    [szzColors.matcha, "rgb(var(--szz-matcha-rgb) / <alpha-value>)"],
    [szzColors["matcha-text"], "rgb(var(--szz-matcha-text-rgb) / <alpha-value>)"],
    [szzColors.amber, "rgb(var(--szz-amber-rgb) / <alpha-value>)"],
    [szzColors["amber-text"], "rgb(var(--szz-amber-text-rgb) / <alpha-value>)"],
    [szzColors.berry, "rgb(var(--szz-berry-rgb) / <alpha-value>)"],
    [szzColors["berry-text"], "rgb(var(--szz-berry-text-rgb) / <alpha-value>)"],
  ];

  for (const [actual, expected] of expectedAlphaMappings) {
    assert.equal(actual, expected);
  }

  for (const deprecatedColorKey of [
    "bamboo",
    "mauve",
    "teaCream",
    "chassis",
    "sidebarIcon",
    "sidebar-icon",
    "actionPlay",
    "action-play",
    "actionPlayText",
    "action-play-text",
    "actionInstall",
    "action-install",
    "actionInstallText",
    "action-install-text",
    "statusOnline",
    "status-online",
    "statusMaintenance",
    "status-maintenance",
    "statusOffline",
    "status-offline",
    "error",
    "matcha-hover",
    "matcha-active",
  ]) {
    assert.equal(szzColors[deprecatedColorKey], undefined, `Deprecated color key "${deprecatedColorKey}" must be removed`);
  }

  assert.equal(extend.fontFamily?.["pixel-sm"], undefined, "Deprecated font-pixel-sm must be removed");
  assert.ok(
    Array.isArray(extend.fontFamily?.pixel) && extend.fontFamily.pixel.some((f: string) => f.includes("MonaS12")),
    "fontFamily.pixel must include MonaS12"
  );
  assert.equal(extend.spacing?.sidebar, "72px");
  assert.equal(extend.spacing?.["sidebar-expanded"], "260px");
});

test("index.html sets Korean language attribute and preserves theme initialization", () => {
  const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
  assert.match(html, /<html\b[^>]*\blang="ko"[^>]*\bdata-theme="latte"/);
  assert.match(html, /localStorage\.getItem\('szz_theme'\)/);
  assert.ok(!html.includes("font-sans"), "index.html body should use font-pixel instead of font-sans");
});
