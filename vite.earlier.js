// @ts-check
/**
 * @file The earlier design, built beside the present one.
 *
 * Settings → Appearance lets a person go back to Zephyrly as it was before
 * the mountain. That is not a theme laid over today's pages: it is the pages
 * themselves, kept in src/earlier, which mirrors src and holds only the
 * files that have changed since. Everything else is shared, so a fix to how
 * tasks are saved is a fix in both.
 *
 * How a file knows which design it is in: its address ends in `?earlier`,
 * and so does that of everything it imports from src. Such an import is
 * answered from src/earlier when the file is there, and from src when it
 * isn't. src/main.jsx starts one or the other; only that one's code loads.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, URL } from "node:url";

const SRC = fileURLToPath(new URL("./src", import.meta.url));
const EARLIER = resolve(SRC, "earlier");
const MARK = "?earlier";
const ENDINGS = ["", ".js", ".jsx", ".ts", ".tsx", "/index.js", "/index.jsx"];

/** @param {string} path */
const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
/** @param {string} dir @param {string} path */
const inside = (dir, path) => path === dir || path.startsWith(dir + sep);

/**
 * The file an import means in the earlier design, or null to leave it to
 * Vite (a package). A file outside src (the backend's shared rules) has one
 * version only, so it comes back without the mark.
 * @param {string} source  as written, mark or no mark
 * @param {string} importer  the file it is written in
 * @param {(path: string) => boolean} [exists]
 * @returns {string | null}
 */
export function resolveEarlier(source, importer, exists = isFile) {
  const wanted = source.replace(/\?.*$/, "");
  const from = importer.replace(/\?.*$/, "");
  // A file of src/earlier stands where its original does.
  const standsAt = inside(EARLIER, from) ? resolve(SRC, relative(EARLIER, from)) : from;
  /** @type {string} */
  let target;
  // Vite has usually written "@/" out in full by the time it asks.
  if (inside(SRC, wanted)) target = wanted;
  else if (wanted.startsWith("@/")) target = resolve(SRC, wanted.slice(2));
  else if (wanted.startsWith(".")) target = resolve(dirname(standsAt), wanted);
  else return null;

  const places = inside(SRC, target) ? [resolve(EARLIER, relative(SRC, target)), target] : [target];
  for (const place of places) {
    const found = ENDINGS.map((ending) => place + ending).find(exists);
    if (found) return inside(SRC, found) ? found + MARK : found;
  }
  return null;
}

export function earlierDesignPlugin() {
  return {
    name: "zephyrly-earlier-design",
    /** @type {"pre"} */
    enforce: "pre",
    /** @param {string} source @param {string | undefined} importer */
    resolveId(source, importer) {
      if (!importer || !(source.endsWith(MARK) || importer.endsWith(MARK))) return null;
      return resolveEarlier(source, importer);
    },
  };
}

/**
 * The files of a build, in two lists: the ones the app is made of, and the
 * ones only the earlier design uses. The service worker keeps the first on
 * every device, and the second on a device that has chosen it.
 * @param {Record<string, any>} bundle  Rollup's, by file name
 */
export function splitBundle(bundle) {
  /** @type {Set<string>} */
  const present = new Set();
  /** @type {Set<string>} */
  const earlier = new Set();
  for (const [file, chunk] of Object.entries(bundle)) {
    if (chunk.type !== "chunk") continue;
    // No file holds code of both: nothing imports across.
    const list = Object.keys(chunk.modules).some((id) => id.endsWith(MARK)) ? earlier : present;
    list.add(file);
    for (const css of chunk.viteMetadata?.importedCss || []) list.add(css);
  }
  const only = [...earlier].filter((file) => !present.has(file));
  return { present: Object.keys(bundle).filter((file) => !only.includes(file)).sort(), earlier: only.sort() };
}

/**
 * Has the page ask for its design's first files straight away. main.jsx
 * chooses the design, so without this they'd be asked for only once
 * main.jsx had arrived: a trip to the server spent waiting.
 */
export function designPreloadPlugin() {
  return {
    name: "zephyrly-design-preload",
    /** @type {"build"} */
    apply: "build",
    transformIndexHtml: {
      /** @type {"post"} */
      order: "post",
      /** @param {string} _html @param {{ bundle?: Record<string, any> }} context */
      handler(_html, { bundle = {} }) {
        /** @param {string} id */
        const firstFiles = (id) => {
          const start = Object.values(bundle).find((chunk) => chunk.type === "chunk" && Object.keys(chunk.modules).includes(id));
          return start ? [start.fileName, ...start.imports, ...(start.viteMetadata?.importedCss || [])] : [];
        };
        const start = resolve(SRC, "start.jsx");
        const files = JSON.stringify([firstFiles(start), firstFiles(start + MARK)]);
        return [{
          tag: "script",
          /** @type {"head"} */
          injectTo: "head",
          children: `${files}[document.documentElement.dataset.design==="earlier"?1:0].forEach(function(f){var l=document.createElement("link"),css=/css$/.test(f);l.rel=css?"preload":"modulepreload";if(css)l.as="style";l.crossOrigin="";l.href="/"+f;document.head.appendChild(l)})`,
        }];
      },
    },
  };
}

/**
 * The packages the earlier design imports. The dev server's own search for
 * packages doesn't follow `?earlier`, so one that only this design uses
 * would be found when a page of it first opens, and packing it then gives
 * every page being loaded at that moment a second React.
 * @returns {string[]}
 */
export function earlierPackages() {
  /** @type {Set<string>} */
  const found = new Set();
  for (const name of readdirSync(EARLIER, { recursive: true, encoding: "utf8" })) {
    if (!/\.jsx?$/.test(name) || name.includes(".test.")) continue;
    for (const [, from] of readFileSync(join(EARLIER, name), "utf8").matchAll(/^(?:import\s+|(?:import|export)\b.*\bfrom\s+|\} from\s+)"((?!@\/)[@a-z][^"]*)";?\s*$/gm)) found.add(from);
  }
  return [...found].sort();
}
