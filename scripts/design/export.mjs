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
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { build, createServer } from "vite";
import { NOW, TIME_ZONE, sampleExtras, sampleState } from "./sample-data.mjs";
import { artboard, canvasIndex, darkArtboard, layout } from "./canvas.mjs";
import { designSystemFiles } from "./system.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, ".design");
const NAMESPACE = "zephyrly";
/** Where the two live in Claude Design. */
const HOME = JSON.parse(readFileSync(path.join(ROOT, "scripts/design/claude-design.json"), "utf8"));

const setting = (name, ...open) => ({ name, title: `Settings: ${open.at(-1)}`, area: "settings", path: "/Settings", open, ready: "main h1" });

/**
 * The pages on the canvas. To add one, add it here.
 *   ready   what to wait for: it has finished loading when this shows
 *   title   what the canvas calls it, when not its name
 *   area    which part of the canvas it goes on (SETS in canvas.mjs)
 *   open    the rows to press, in order, to get there from its address
 *   fills   as tall as the screen, never taller
 *   settles how long it goes on changing by itself after that, in milliseconds
 *   screens only these screens
 *   user    who is signed in, when not the sample account
 */
export const PAGES = [
  { name: "Home", path: "/Home", ready: '[data-testid="home-block-month"]' },
  { name: "Today", path: "/Today", ready: ".ds-list" },
  { name: "Calendar", path: "/Calendar", ready: "main h1, main header", fills: true },
  { name: "Tasks", path: "/Active", ready: ".ds-list" },
  { name: "Groupings", title: "Tasks, grouped", path: "/Groupings", ready: '[data-testid="group-tod"]', fills: true },
  { name: "Completed", title: "Tasks, completed", path: "/Completed", ready: ".ds-list" },
  { name: "Notes", path: "/Notes", ready: '[data-testid^="note-row-"]', fills: true },
  { name: "Note", title: "A note, open", path: "/Notes?note=note-1", ready: ".tiptap-prose", fills: true, screens: ["Phone"] },
  { name: "Schedule", title: "A note as a schedule", path: "/Notes?note=note-4", ready: '[data-testid="schedule-add-day"]', fills: true },
  { name: "RecentlyDeleted", title: "Recently deleted", path: "/RecentlyDeleted", ready: "text=Print the tickets" },

  { name: "Mountain", title: "The mountain", area: "climb", path: "/Mountain", ready: '[data-testid="world"][data-ready]', settles: 2500, fills: true },
  { name: "Climb", title: "The climb", area: "climb", path: "/Climb", ready: '[data-testid="climb-canvas"]', fills: true },
  { name: "Wall", title: "On the wall", area: "climb", path: "/Climb?view=wall&task=task-3", ready: "text=How long do you want to climb?", fills: true },
  { name: "Camp", title: "Camp", area: "climb", path: "/Climb?view=camp", ready: '[data-testid="camp"]', fills: true },
  { name: "Range", title: "Every day so far", area: "climb", path: "/Climb?view=range", ready: '[data-testid="range"]', fills: true },
  { name: "Expeditions", area: "climb", path: "/Expeditions", ready: '[data-testid="expeditions"]', fills: true },
  { name: "Expedition", title: "One expedition", area: "climb", path: "/Expeditions?to=kitchen", ready: '[data-testid="expedition"]', fills: true },

  { name: "Settings", area: "settings", path: "/Settings", ready: '[data-testid="settings-legal-links"]' },
  setting("SettingsAppearance", "Appearance"),
  setting("SettingsTasks", "Tasks and Notes"),
  setting("SettingsNotifications", "Notifications"),
  setting("SettingsAdvancedNotifications", "Notifications", "Advanced"),
  setting("SettingsCalendars", "Calendars"),
  setting("SettingsConnectedApps", "Connected apps"),
  setting("SettingsFiles", "Files"),
  setting("SettingsExport", "Export & restore"),
  setting("SettingsPlus", "Zephyrly Plus"),
  setting("SettingsDevices", "Signed-in devices"),

  { name: "Login", title: "Sign in", area: "outside", path: "/login", ready: "form, button", user: null },
  { name: "Connect", title: "Connect an AI app", area: "outside", path: "/connect/sample", ready: "text=claude.ai" },
  { name: "Terms", area: "outside", path: "/terms", ready: "h1" },
  { name: "Privacy", area: "outside", path: "/privacy", ready: "h1" },
  { name: "NotFound", title: "Page not found", area: "outside", path: "/nothing-here", ready: "h1, h2", user: { ...sampleState.currentUser, role: "user" } },
];
/** Pictures of what is painted are taken at twice the size, so they stay sharp when the canvas is zoomed in. */
const SHARP = 2;
const SCREENS = [
  { name: "Desktop", width: 1440, height: 900 },
  { name: "Phone", width: 390, height: 844 },
];

/**
 * Runs in the page: the drawn page as plain markup, each element marked
 * with where it came from. What the app paints on a canvas (the climber,
 * the mountain) isn't markup, so it comes along as pictures: `picture:0`
 * in the markup is the first of `pictures`.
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

  const pictures = [];
  originals.forEach((element, index) => {
    if (element.tagName !== "CANVAS") return;
    const flat = document.createElement("canvas");
    Object.assign(flat, { width: element.width, height: element.height });
    const paint = flat.getContext("2d", { willReadFrequently: true });
    if (element.width && element.height) paint.drawImage(element, 0, 0);
    const painted = element.width && element.height && paint.getImageData(0, 0, flat.width, flat.height).data.some((value, at) => at % 4 === 3 && value > 0);
    if (!painted) { copies[index].remove(); return; }
    const picture = document.createElement("img");
    for (const { name, value } of copies[index].attributes) if (name !== "width" && name !== "height") picture.setAttribute(name, value);
    picture.setAttribute("alt", "");
    picture.setAttribute("src", `picture:${pictures.length}`);
    pictures.push(flat.toDataURL("image/webp", 0.92).split(",")[1]);
    copies[index].replaceWith(picture);
    // A browser without a window loses a strip of a 3D canvas that has something solid over its other end. A flat copy of it is photographed right.
    if (!element.getContext("2d")) {
      flat.className = element.className;
      element.replaceWith(flat);
    }
  });

  // What the app writes on <html> as it runs, such as the sky's colours at this hour. Not what it only moves things by.
  const page = document.documentElement.style;
  const vars = Object.fromEntries([...page].filter((name) => name.startsWith("--") && !["--picture", "--travel"].includes(name)).map((name) => [name, page.getPropertyValue(name).trim()]));
  const sheets = [...document.querySelectorAll("style[data-vite-dev-id]")].map((sheet) => [sheet.dataset.viteDevId, sheet.textContent]);
  return { html: copy.innerHTML, pictures, vars, sheets };
}

/**
 * Runs in a page: one page from its light and dark versions. The two are
 * the same markup, with two exceptions. Where the app works a colour out
 * itself (a calendar's own colour, tinted for the theme), it becomes a
 * rule per theme. Where it draws something else (Settings shows a sun or
 * a moon, and a picture is painted for the light it is in), both are kept
 * and each theme hides the other's. The theme is the artboard's own: a
 * light page has hills on it that are `.dark`.
 */
function joinThemes({ light, dark }) {
  const parse = (html) => {
    const holder = document.implementation.createHTMLDocument("").createElement("div");
    holder.innerHTML = html;
    return holder;
  };
  const rules = [];
  let themed = 0;
  let kept = false;
  const classOf = (element) => element.getAttribute("class") || "";
  const join = (element, other) => {
    const alike = element.tagName === other.tagName && classOf(element) === classOf(other) && element.childElementCount === other.childElementCount && element.getAttribute("src") === other.getAttribute("src");
    if (!alike) {
      // Something small is a difference in the design. Something big is a page that hadn't finished loading.
      const size = Math.max(...[element, other].map((one) => one.querySelectorAll("*").length));
      if (size > 12) throw new Error(`Light and dark draw ${element.getAttribute("data-src")} differently (${size} elements).`);
      const second = other.cloneNode(true);
      element.classList.add("only-light");
      second.classList.add("only-dark");
      element.after(second);
      if (!kept) rules.push('[class="dark"] .only-light,[class="light"] .only-dark{display:none!important}');
      kept = true;
      return;
    }
    const pairs = [...element.children].map((child, index) => [child, other.children[index]]);
    const [lightStyle, darkStyle] = [element.getAttribute("style") || "", other.getAttribute("style") || ""];
    if (lightStyle !== darkStyle) {
      const name = `theme-${(themed += 1)}`;
      element.classList.add(name);
      element.removeAttribute("style");
      rules.push(`.${name}{${lightStyle}}`, `[class="dark"] .${name}{${darkStyle}}`);
    }
    pairs.forEach(([one, two]) => join(one, two));
  };
  const page = parse(light);
  join(page, parse(dark));
  return { html: page.innerHTML, rules: rules.map((rule) => `${rule}\n`).join("") };
}

async function openPage(browser, origin, installMockBackend, { page: spec, screen, dark }) {
  const context = await browser.newContext({
    viewport: { width: screen.width, height: screen.height },
    deviceScaleFactor: SHARP,
    timezoneId: TIME_ZONE,
    locale: "en-US",
    reducedMotion: "reduce",
    serviceWorkers: "block",
    // The theme comes from the computer's own setting, as it does for a new account.
    colorScheme: dark ? "dark" : "light",
  });
  const page = await context.newPage();
  // Not asked yet, as on a new device. A browser without a window answers this differently from run to run.
  await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
  // The mountain is drawn whether or not there is a graphics chip, and what is drawn is still there to be copied afterwards.
  await page.addInitScript(() => {
    const own = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(kind, how) {
      return own.call(this, kind, kind.startsWith("webgl") ? { ...how, failIfMajorPerformanceCaveat: false, preserveDrawingBuffer: true } : how);
    };
  });
  // Someone who has been here before: the mountain and the climb no longer say how they work.
  await page.addInitScript(() => { for (const key of ["mountainLearned", "climbLearned"]) localStorage.setItem(key, "true"); });
  await page.clock.setFixedTime(new Date(`${NOW}-05:00`));
  await installMockBackend(page, spec.user === undefined ? sampleState : { ...sampleState, currentUser: spec.user });
  await page.addInitScript((extras) => Object.assign(window.__TASKFLOW_E2E_BACKEND__.state, extras), sampleExtras);
  await page.goto(`${origin}${spec.path}`);
  for (const row of spec.open ?? []) await page.locator("main").getByRole("button", { name: row }).first().click();
  // The pointer rests nowhere, so no row it pressed on the way is lit.
  await page.mouse.move(0, 0);
  await page.locator(spec.ready).first().waitFor({ timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(spec.settles ?? 800);
  // As tall as its content, so nothing is below the edge of the artboard.
  let height = screen.height;
  if (!spec.fills) {
    height = Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight));
    await page.setViewportSize({ width: screen.width, height });
    await page.waitForTimeout(400);
  }
  // At rest: nothing scrolled, and no field waiting to be typed in. Markup can hold neither.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    for (const element of document.querySelectorAll("*")) if (element.scrollLeft || element.scrollTop) element.scrollTo({ left: 0, top: 0, behavior: "instant" });
  });
  await page.waitForTimeout(300);
  return { context, page, height };
}

/** Puts a picture beside the pages, once however many pages show it. Named after what it holds, so a page kept from an earlier export keeps its own. */
function keepPicture(canvas, data) {
  const bytes = Buffer.from(data, "base64");
  const file = `pictures/${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.webp`;
  mkdirSync(path.join(canvas, "pictures"), { recursive: true });
  writeFileSync(path.join(canvas, file), bytes);
  return file;
}

/** Does `work` for every item, a few at a time, and gives the answers in the items' order. */
async function eachOf(items, work) {
  const answers = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < items.length) {
      const index = next++;
      answers[index] = await work(items[index]);
    }
  }));
  return answers;
}

/**
 * Draws the exported pages on their own, without the app, and compares
 * them with the app's own screens. An export that lost something fails
 * here rather than on the canvas.
 */
async function checkAgainstApp(browser, boards, css, shots) {
  const folder = path.join(OUT, "check");
  cpSync(path.join(OUT, "canvas/project/pictures"), path.join(folder, "pictures"), { recursive: true });
  writeFileSync(path.join(folder, "app.css"), css.replaceAll("../fonts/", "../system/project/fonts/"));
  const far = [];
  const pictures = boards.flatMap((board) => ["light", "dark"].map((mode) => ({ ...board, mode })));
  await eachOf(pictures, async ({ page: spec, screen, height, html, rules, mode }) => {
    const name = `${spec.name}-${screen.name}-${mode}`;
    const file = path.join(folder, `${name}.html`);
    writeFileSync(file, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><style>body{margin:0}${rules}</style><div class="${mode}"><div class="text-foreground" style="min-height:100vh;background:var(--surface-page)">${html}</div></div>`);
    const page = await browser.newPage({ viewport: { width: screen.width, height }, deviceScaleFactor: SHARP, reducedMotion: "reduce" });
    await page.goto(`file://${file}`);
    await page.evaluate(() => document.fonts.ready);
    const drawn = await page.screenshot({ scale: "css" });
    await page.close();
    const [a, b] = await Promise.all([drawn, path.join(shots, `${name}.png`)].map((image) => sharp(image).removeAlpha().raw().toBuffer()));
    let off = a.length === b.length ? 0 : a.length;
    for (let i = 0; i < a.length && a.length === b.length; i += 3) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 48) off += 1;
    }
    const share = (off / (a.length / 3)) * 100;
    console.log(`${name}: ${share.toFixed(3)}% of the picture differs from the app`);
    if (share > 0.2) far.push(name);
  });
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
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

  /** Every page's own styles: a page only brings the ones it needs. */
  const sheets = new Map();
  let css = "";
  let boards = [];
  try {
    const wanted = SCREENS.flatMap((screen) => PAGES.filter((page) => !page.screens || page.screens.includes(screen.name)).map((page) => ({ page, screen })));
    boards = await eachOf(wanted, async ({ page, screen }) => {
      const taken = {};
      const vars = {};
      let { height } = screen;
      for (const dark of [false, true]) {
        const opened = await openPage(browser, origin, installMockBackend, { page, screen, dark });
        const mode = dark ? "dark" : "light";
        const drawn = await opened.page.evaluate(takePage, ROOT);
        taken[mode] = drawn.html.replaceAll(/picture:(\d+)/g, (_, index) => keepPicture(canvas, drawn.pictures[index]));
        vars[mode] = drawn.vars;
        for (const [id, sheet] of drawn.sheets) sheets.set(id, sheet);
        height = opened.height;
        await opened.page.screenshot({ path: path.join(shots, `${page.name}-${screen.name}-${mode}.png`), scale: "css" });
        await opened.context.close();
      }
      const blank = await browser.newPage();
      const joined = await blank.evaluate(joinThemes, taken).catch((error) => { throw new Error(`${page.name}, ${screen.name}: ${error.message}`); });
      await blank.close();
      console.log(`${page.name}, ${screen.name.toLowerCase()}: ${screen.width} × ${height}`);
      return { page, screen, height, vars, ...joined };
    });
    // The two the app starts with (src/start.jsx) come first, as they do there.
    const first = ["zephyrly.css", "index.css"];
    const place = (id) => (first.indexOf(path.basename(id)) + 1 || first.length + 1);
    css = [...sheets].sort(([a], [b]) => place(a) - place(b) || a.localeCompare(b)).map(([, sheet]) => sheet).join("\n");
    css = css.replaceAll(/url\(["']?\/fonts\//g, (match) => match.replace("/fonts/", "../fonts/"));
    // The app sets this on <html>; on a canvas the theme sits further in, and
    // without it a dark page gets the browser's white scrollbars and controls.
    css += "\n.light{color-scheme:light}.dark{color-scheme:dark}\n";
    // What the app sets for the whole page, on <html>: here the artboard's
    // own theme does, and not a dark hill inside a light page.
    css = css.replaceAll("html.dark", '[class="dark"]').replaceAll("html:not(.dark)", '[class="light"]');
    // So with what it writes there as it runs. What nearly every page has is
    // theirs together; the journal's spine, and the sky over the pages that
    // are signed out, are each page's own.
    for (const mode of ["light", "dark"]) {
      const all = boards.map((board) => board.vars[mode]);
      const usual = {};
      for (const name of new Set(all.flatMap(Object.keys))) {
        const values = all.map((vars) => vars[name]);
        const [most] = [...new Set(values)].sort((a, b) => values.filter((value) => value === b).length - values.filter((value) => value === a).length);
        if (most !== undefined) usual[name] = most;
      }
      const rule = (vars) => (Object.keys(vars).length ? `[class="${mode}"]{${Object.entries(vars).map(([name, value]) => `${name}:${value}`).join(";")}}\n` : "");
      css += rule(usual);
      for (const board of boards) board.rules += rule(Object.fromEntries(Object.entries(board.vars[mode]).filter(([name, value]) => usual[name] !== value)));
    }
    cpSync(path.join(ROOT, "public/fonts"), path.join(system, "fonts"), { recursive: true, filter: (file) => !path.extname(file) || css.includes(path.basename(file)) });
    await checkAgainstApp(browser, boards, css, shots);

    // The design system.
    await build({
      configFile: false,
      logLevel: "error",
      resolve: { alias: [
        // The climber on a page's ridge belongs to the app: it brings the account's tasks and what this device keeps.
        { find: "@/components/company/Company", replacement: path.join(ROOT, "scripts/design/globals/company.js") },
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
