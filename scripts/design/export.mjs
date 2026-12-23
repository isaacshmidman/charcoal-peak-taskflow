#!/usr/bin/env node
/**
 * Turns the app, as the code draws it today, into what Claude Design
 * reads: a design system and a canvas of editable pages
 * (docs/claude-design.md). Run it with `npm run design:export`; it
 * writes to .design/, which git ignores, and changes nothing else.
 *
 * The pages are not redrawn by hand. The app is started with a made-up
 * account (the same stand-in backend the Playwright tests use), each page
 * is opened in a browser, and the page as drawn is saved. Every element
 * carries `data-src`, the file and line that drew it, and, for a shared
 * component, `data-used`, the line that asked for it. That is how an edit
 * made on the canvas finds its way back (scripts/design/changes.mjs).
 *
 * CHROMIUM_PATH picks the browser, when it isn't Playwright's own.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { build, createServer } from "vite";
import { NOW, TIME_ZONE, sampleState } from "./sample-data.mjs";
import { artboard, canvasIndex, darkArtboard, layout } from "./canvas.mjs";
import { designSystemFiles } from "./system.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, ".design");
const NAMESPACE = "zephyrly";
/** Where the two live in Claude Design. */
const HOME = JSON.parse(readFileSync(path.join(ROOT, "scripts/design/claude-design.json"), "utf8"));

/** The pages on the canvas. To add one, add it here. `fills`: as tall as the screen, never taller. */
export const PAGES = [
  { name: "Home", path: "/Home", ready: '[data-testid="home-block-month"]' },
  { name: "Today", path: "/Today", ready: ".ds-list" },
  { name: "Calendar", path: "/Calendar", ready: "main h1, main header", fills: true },
];
const SCREENS = [
  { name: "Desktop", width: 1440, height: 900 },
  { name: "Phone", width: 390, height: 844 },
];

/**
 * Runs in the page: the drawn page as plain markup, each element marked
 * with where it came from.
 */
function takePage(root) {
  const source = document.getElementById("root");
  const copy = source.cloneNode(true);
  const originals = [source, ...source.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];

  const where = (fiber) => {
    const at = fiber?._debugSource;
    if (!at?.fileName?.startsWith(`${root}/src/`)) return null;
    return `${at.fileName.slice(root.length + 1)}:${at.lineNumber}`;
  };

  originals.forEach((element, index) => {
    const out = copies[index];
    const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$"));
    // The nearest line in src/ that drew this, then the first line in a
    // different file above it, which is where the component was used.
    const fiber = key ? element[key] : null;
    let drawn = null;
    let used = null;
    for (let up = fiber; up && !used; up = up._debugOwner) {
      const at = where(up);
      if (!at) continue;
      if (!drawn) drawn = at;
      else if (at.split(":")[0] !== drawn.split(":")[0]) used = at;
    }
    // An icon is one thing: its strokes needn't each say where it's from.
    const insideIcon = element.parentElement?.closest("svg");
    if (drawn && element !== source && !insideIcon) {
      out.setAttribute("data-src", drawn);
      if (used && drawn.startsWith("src/components/")) out.setAttribute("data-used", used);
    }

    // What a form field holds is a property, not markup.
    if (element.tagName === "INPUT" && element.value) out.setAttribute("value", element.value);
    if (element.tagName === "TEXTAREA") out.textContent = element.value;
    for (const name of [...out.getAttributeNames()]) {
      if (/^(data-testid|data-projection-id|aria-controls|aria-describedby|data-radix-.*)$/.test(name) || (name === "id" && out.id.startsWith("radix-"))) {
        out.removeAttribute(name);
      }
    }
    // Leftovers of an entrance animation that has finished, unless they
    // are holding back a class that would say otherwise.
    const classes = element.getAttribute("class") || "";
    if (out.style?.opacity === "1" && !/opacity-/.test(classes)) out.style.removeProperty("opacity");
    if (out.style?.transform === "none" && !/(translate|scale|rotate)-/.test(classes)) out.style.removeProperty("transform");
    if (out.getAttribute("style") === "") out.removeAttribute("style");
  });
  copy.querySelectorAll("script, style").forEach((element) => element.remove());
  return copy.innerHTML;
}

/**
 * Runs in a page: one page from its light and dark versions. The two are
 * the same markup, except where the app works a colour out itself (a
 * calendar's own colour, tinted for the theme). Those become a rule per
 * theme.
 */
function joinThemes({ light, dark }) {
  const parse = (html) => {
    const holder = document.implementation.createHTMLDocument("").createElement("div");
    holder.innerHTML = html;
    return holder;
  };
  const [a, b] = [parse(light), parse(dark)];
  const [as, bs] = [[...a.querySelectorAll("*")], [...b.querySelectorAll("*")]];
  if (as.length !== bs.length) throw new Error(`Light has ${as.length} elements and dark ${bs.length}.`);
  const rules = [];
  as.forEach((element, index) => {
    const other = bs[index];
    const [lightStyle, darkStyle] = [element.getAttribute("style") || "", other.getAttribute("style") || ""];
    const [lightClass, darkClass] = [element.getAttribute("class") || "", other.getAttribute("class") || ""];
    if (lightClass !== darkClass) throw new Error(`Light and dark draw ${element.getAttribute("data-src")} with different classes.`);
    if (lightStyle === darkStyle) return;
    const name = `theme-${rules.length / 2 + 1}`;
    element.classList.add(name);
    element.removeAttribute("style");
    rules.push(`.${name}{${lightStyle}}`, `.dark .${name}{${darkStyle}}`);
  });
  return { html: a.innerHTML, rules: rules.map((rule) => `${rule}\n`).join("") };
}

async function openPage(browser, origin, installMockBackend, { page: spec, screen, dark }) {
  const context = await browser.newContext({
    viewport: { width: screen.width, height: screen.height },
    timezoneId: TIME_ZONE,
    locale: "en-US",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(`${NOW}-05:00`));
  await page.addInitScript((value) => localStorage.setItem("appearance", value), dark ? "dark" : "light");
  await installMockBackend(page, sampleState);
  await page.goto(`${origin}${spec.path}`);
  await page.locator(spec.ready).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  // As tall as its content, so nothing is below the edge of the artboard.
  let height = screen.height;
  if (!spec.fills) {
    height = Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight));
    await page.setViewportSize({ width: screen.width, height });
    await page.waitForTimeout(400);
  }
  return { context, page, height };
}

/**
 * Draws the exported pages on their own, without the app, and compares
 * them with the app's own screens. An export that lost something fails
 * here rather than on the canvas.
 */
async function checkAgainstApp(browser, boards, css, shots) {
  const folder = path.join(OUT, "check");
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "app.css"), css.replaceAll("../fonts/", "../system/project/fonts/"));
  const far = [];
  for (const { page: spec, screen, height, html, rules } of boards) {
    for (const mode of ["light", "dark"]) {
      const name = `${spec.name}-${screen.name}-${mode}`;
      const file = path.join(folder, `${name}.html`);
      writeFileSync(file, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><style>body{margin:0}${rules}</style><div class="${mode}"><div class="text-foreground" style="min-height:100vh;background:var(--surface-page)">${html}</div></div>`);
      const page = await browser.newPage({ viewport: { width: screen.width, height }, reducedMotion: "reduce" });
      await page.goto(`file://${file}`);
      await page.evaluate(() => document.fonts.ready);
      const drawn = await page.screenshot();
      await page.close();
      const [a, b] = await Promise.all([drawn, path.join(shots, `${name}.png`)].map((image) => sharp(image).removeAlpha().raw().toBuffer()));
      let off = a.length === b.length ? 0 : a.length;
      for (let i = 0; i < a.length && a.length === b.length; i += 3) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 48) off += 1;
      }
      const share = (off / (a.length / 3)) * 100;
      console.log(`${name}: ${share.toFixed(3)}% of the picture differs from the app`);
      if (share > 0.2) far.push(name);
    }
  }
  if (far.length) throw new Error(`These don't look like the app: ${far.join(", ")}. See .design/check and .design/reference.`);
}

/** Draws each component's preview, as the design system's page does, and fails if one doesn't. */
async function checkComponents(browser, system) {
  const { libraries } = JSON.parse(readFileSync(path.join(system, "design-system.json"), "utf8"));
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const name of readdirSync(path.join(system, "components"))) {
    const preview = path.join(system, "components", name, "preview.html");
    if (!existsSync(preview)) continue;
    await page.goto("about:blank");
    for (const file of ["tokens.css", "components/bundle.css"]) await page.addStyleTag({ path: path.join(system, file) });
    for (const file of [...libraries.map((library) => library.file), "components/bundle.js"]) await page.addScriptTag({ path: path.join(system, file) });
    const [, body] = /<body>([\s\S]*)<\/body>/.exec(readFileSync(preview, "utf8"));
    const script = /<script>([\s\S]*)<\/script>/.exec(body)?.[1];
    await page.evaluate((html) => { document.body.innerHTML = html; }, body.replace(/<script>[\s\S]*<\/script>/, ""));
    if (script) await page.addScriptTag({ content: script });
    await page.waitForTimeout(100);
    const drawn = await page.evaluate(() => (document.querySelector("#root") ?? document.body).childElementCount);
    if (errors.length || !drawn) throw new Error(`The preview of ${name} doesn't draw: ${errors[0] ?? "it is empty"}`);
  }
  await page.close();
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  const system = path.join(OUT, "system/project");
  const canvas = path.join(OUT, "canvas/project");
  const shots = path.join(OUT, "reference");
  for (const folder of [system, canvas, shots]) mkdirSync(folder, { recursive: true });
  process.chdir(ROOT);

  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
  const server = await createServer({ mode: "e2e", logLevel: "error", server: { port: 4990, strictPort: false } });
  await server.listen();
  const origin = server.resolvedUrls.local[0].replace(/\/$/, "");
  const { installMockBackend } = await server.ssrLoadModule("/e2e/utils/mockBackend.ts");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });

  let css = "";
  const boards = [];
  try {
    for (const screen of SCREENS) {
      for (const page of PAGES) {
        const taken = {};
        let { height } = screen;
        for (const dark of [false, true]) {
          const opened = await openPage(browser, origin, installMockBackend, { page, screen, dark });
          taken[dark ? "dark" : "light"] = await opened.page.evaluate(takePage, ROOT);
          if (!css) {
            css = await opened.page.evaluate(() =>
              [...document.querySelectorAll("style[data-vite-dev-id]")].map((sheet) => sheet.textContent).join("\n"));
          }
          height = opened.height;
          await opened.page.screenshot({ path: path.join(shots, `${page.name}-${screen.name}-${dark ? "dark" : "light"}.png`) });
          await opened.context.close();
        }
        const blank = await browser.newPage();
        boards.push({ page, screen, height, ...await blank.evaluate(joinThemes, taken) });
        await blank.close();
        console.log(`${page.name}, ${screen.name.toLowerCase()}: ${screen.width} × ${height}`);
      }
    }
    css = css.replaceAll(/url\(["']?\/fonts\//g, (match) => match.replace("/fonts/", "../fonts/"));
    cpSync(path.join(ROOT, "public/fonts"), path.join(system, "fonts"), { recursive: true, filter: (file) => !file.endsWith(".txt") });
    await checkAgainstApp(browser, boards, css, shots);

    // The design system.
    await build({
      configFile: false,
      logLevel: "error",
      resolve: { alias: [
        { find: "@", replacement: path.join(ROOT, "src") },
        // The canvas brings its own React, and there must be only one.
        { find: /^react\/jsx-runtime$/, replacement: path.join(ROOT, "scripts/design/globals/jsx-runtime.js") },
        { find: /^react-dom$/, replacement: path.join(ROOT, "scripts/design/globals/react-dom.js") },
        { find: /^react$/, replacement: path.join(ROOT, "scripts/design/globals/react.js") },
      ] },
      // Said outright: the app's own server, above, left this process in development mode.
      esbuild: { jsx: "automatic", jsxDev: false },
      define: { "process.env.NODE_ENV": '"production"' },
      publicDir: false,
      build: {
        outDir: path.join(system, "components"),
        emptyOutDir: false,
        lib: { entry: path.join(ROOT, "scripts/design/components.jsx"), name: "Zephyrly", formats: ["iife"], fileName: () => "bundle.js" },
      },
    });
    for (const [file, text] of Object.entries(designSystemFiles({ root: ROOT, css, commit }))) {
      mkdirSync(path.dirname(path.join(system, file)), { recursive: true });
      writeFileSync(path.join(system, file), text);
    }
    await checkComponents(browser, system);
  } finally {
    await browser.close();
    await server.close();
  }

  // The canvas: a page to play on, and the site as it is, to compare with.
  const placed = layout(boards);
  for (const board of placed) {
    writeFileSync(path.join(canvas, `${board.name}.dc.html`), board.of ? darkArtboard(board, { namespace: NAMESPACE }) : artboard(board, { namespace: NAMESPACE, boards: placed }));
  }
  writeFileSync(path.join(canvas, "canvas.json"), JSON.stringify(canvasIndex(placed, { commit, system: HOME.system, namespace: NAMESPACE }), null, 1));
  // The canvas carries its own copy of what its pages need.
  for (const file of ["tokens.json", "components/bundle.js", "fonts"]) {
    cpSync(path.join(system, file), path.join(canvas, "ds", NAMESPACE, file), { recursive: true });
  }
  writeFileSync(path.join(canvas, "ds", NAMESPACE, "components/bundle.css"), css);
  const bundle = readFileSync(path.join(system, "components/bundle.js")).length;
  console.log(`\n.design/ is ready, from ${commit}: ${placed.length} artboards, component bundle ${Math.round(bundle / 1024)} KB.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
