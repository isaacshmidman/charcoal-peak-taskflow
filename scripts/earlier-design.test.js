// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { earlierPackages, resolveEarlier, splitBundle } from "../vite.earlier.js";

const src = resolve(import.meta.dirname, "../src");
const at = (path) => join(src, path);

describe("resolveEarlier", () => {
  const files = new Set([
    at("pages/Home.jsx"), at("earlier/pages/Home.jsx"), at("lib/utils.js"), at("start.jsx"),
    at("components/nav/useNav.js"), at("earlier/components/nav/useNav.js"), at("earlier/components/nav/Sidebar.jsx"),
    resolve(src, "../backend/lib/schedule.js"),
  ]);
  const find = (source, importer) => resolveEarlier(source, importer, (path) => files.has(path));

  it("takes the earlier file where there is one, and the shared one where there isn't", () => {
    expect(find("@/pages/Home.jsx", at("start.jsx?earlier"))).toBe(at("earlier/pages/Home.jsx?earlier"));
    expect(find("@/lib/utils", at("earlier/pages/Home.jsx?earlier"))).toBe(at("lib/utils.js?earlier"));
    expect(find(at("pages/Home"), at("start.jsx?earlier"))).toBe(at("earlier/pages/Home.jsx?earlier"));
  });

  it("reads a neighbour's address from where the original stands", () => {
    expect(find("./useNav", at("earlier/components/nav/Sidebar.jsx?earlier"))).toBe(at("earlier/components/nav/useNav.js?earlier"));
    expect(find("../../lib/utils", at("earlier/components/nav/useNav.js?earlier"))).toBe(at("lib/utils.js?earlier"));
  });

  it("leaves one copy of the backend's rules, and packages to Vite", () => {
    expect(find("../../backend/lib/schedule.js", at("lib/schedule.js?earlier"))).toBe(resolve(src, "../backend/lib/schedule.js"));
    expect(find("react", at("start.jsx?earlier"))).toBeNull();
  });
});

it("splitBundle keeps what only the earlier design uses in a list of its own", () => {
  const chunk = (id, css = []) => ({ type: "chunk", modules: { [id]: {} }, viteMetadata: { importedCss: new Set(css) } });
  const { present, earlier } = splitBundle({
    "main.js": chunk("/src/main.jsx"),
    "now.js": chunk("/src/start.jsx", ["now.css", "both.css"]),
    "then.js": chunk("/src/start.jsx?earlier", ["then.css", "both.css"]),
    "home.js": chunk("/src/earlier/pages/Home.jsx?earlier"),
    "react.js": chunk("/node_modules/react/index.js"),
    "now.css": { type: "asset" }, "then.css": { type: "asset" }, "both.css": { type: "asset" }, "font.woff2": { type: "asset" },
  });
  expect(earlier).toEqual(["home.js", "then.css", "then.js"]);
  expect(present).toEqual(["both.css", "font.woff2", "main.js", "now.css", "now.js", "react.js"]);
});

it("every file of the earlier design is there because the present one differs or is gone", () => {
  const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
  const files = walk(at("earlier"));
  expect(files.length).toBeGreaterThan(50);
  // Tests of it are the browser's (e2e/earlier.spec.ts); vitest would run these against today's files.
  expect(files.filter((file) => /\.(test|spec)\./.test(file))).toEqual([]);
  expect(existsSync(at("earlier/App.jsx"))).toBe(true);
});

it("names the packages the earlier design imports, and nothing that isn't one", () => {
  const { dependencies } = JSON.parse(readFileSync(resolve(src, "../package.json"), "utf8"));
  const named = earlierPackages();
  expect(named).toContain("react");
  // Only the earlier calendar uses it: found late, it gave open pages a second React.
  expect(named).toContain("date-fns/subMonths");
  const root = (name) => name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/");
  expect(named.filter((name) => !dependencies[root(name)])).toEqual([]);
});
