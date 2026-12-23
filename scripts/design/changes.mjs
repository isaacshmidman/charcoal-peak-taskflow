#!/usr/bin/env node
/**
 * What someone changed on the canvas, and where in the code it is drawn.
 *
 *   npm run design:changes -- <folder with the canvas's .dc.html files>
 *
 * Each page on "Play" is compared with the same page on "Site today"
 * (see docs/claude-design.md). It prints every difference with the file
 * and line that draws the element. It changes nothing: a design edit is a
 * wish about one drawn page, and what it should mean in the code (this
 * row or every row, a new variant or a new default) is a decision.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";

const window = new Window();

/** The drawn page inside a .dc.html file. */
function pageOf(source) {
  const body = /<x-dc>([\s\S]*)<\/x-dc>/.exec(source)?.[1];
  if (body == null) throw new Error("Not a canvas page: it has no <x-dc>.");
  const holder = window.document.createElement("div");
  holder.innerHTML = body.replace(/<helmet>[\s\S]*?<\/helmet>/, "");
  return holder;
}

const squash = (text) => text.replaceAll(/\s+/g, " ").trim();
const kind = (element) => [element.tagName, element.getAttribute("data-src"), element.getAttribute("data-used")].join("|");
const own = (element) => squash([...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join(" "));

function describe(element) {
  const words = squash(element.textContent) || element.getAttribute("aria-label") || "";
  return `<${element.tagName.toLowerCase()}>${words ? ` “${words.length > 40 ? `${words.slice(0, 40)}…` : words}”` : ""}`;
}

function whereIs(element) {
  for (let up = element; up; up = up.parentElement) {
    const drawn = up.getAttribute?.("data-src");
    if (!drawn) continue;
    const used = up.getAttribute("data-used");
    return `${up === element ? "" : "inside "}${drawn}${used ? ` (used at ${used})` : ""}`;
  }
  return "nowhere in the code yet";
}

function styles(element) {
  const text = element.getAttribute("style") || "";
  // A semicolon inside brackets or quotes belongs to the value.
  return new Map([...text.matchAll(/([\w-]+)\s*:\s*((?:\([^)]*\)|"[^"]*"|'[^']*'|[^;])+)/g)].map(([, name, value]) => [name.toLowerCase(), squash(value)]));
}

/** The pairs of `before` and `after` that are the same element, in order. */
function pair(before, after) {
  const same = (a, b) => (kind(a) !== kind(b) ? 0 : squash(a.textContent) === squash(b.textContent) ? 5 : 2);
  const best = Array.from({ length: before.length + 1 }, () => new Array(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      const match = same(before[i], after[j]);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], match ? match + best[i + 1][j + 1] : 0);
    }
  }
  const pairs = [];
  let [i, j] = [0, 0];
  while (i < before.length && j < after.length) {
    const match = same(before[i], after[j]);
    if (match && best[i][j] === match + best[i + 1][j + 1]) pairs.push([before[i++], after[j++]]);
    else if (best[i][j] === best[i + 1][j]) i += 1;
    else j += 1;
  }
  return pairs;
}

function compare(before, after, found) {
  const say = (what) => found.push({ what, element: describe(after), where: whereIs(before) });

  for (const name of new Set([...before.getAttributeNames(), ...after.getAttributeNames()])) {
    const [was, is] = [before.getAttribute(name), after.getAttribute(name)];
    // Links on the two pages of the canvas lead to their own copies.
    if (was === is || name === "href" || name === "data-src" || name === "data-used") continue;
    if (name === "class") {
      const [old, now] = [was, is].map((value) => new Set((value || "").split(/\s+/).filter(Boolean)));
      const [gone, added] = [[...old].filter((one) => !now.has(one)), [...now].filter((one) => !old.has(one))];
      if (added.length) say(`class added: ${added.join(" ")}`);
      if (gone.length) say(`class removed: ${gone.join(" ")}`);
    } else if (name === "style") {
      const [old, now] = [styles(before), styles(after)];
      for (const property of new Set([...old.keys(), ...now.keys()])) {
        if (old.get(property) !== now.get(property)) say(`${property}: ${old.get(property) ?? "(not set)"} → ${now.get(property) ?? "(removed)"}`);
      }
    } else say(`${name}: ${was ?? "(not set)"} → ${is ?? "(removed)"}`);
  }
  if (own(before) !== own(after)) say(`text: “${own(before)}” → “${own(after)}”`);

  const [olds, news] = [[...before.children], [...after.children]];
  const pairs = pair(olds, news);
  const kept = new Set(pairs.flat());
  for (const old of olds) if (!kept.has(old)) found.push({ gone: old, element: describe(old), where: whereIs(old), what: "removed" });
  for (const now of news) {
    if (kept.has(now)) continue;
    const beside = now.previousElementSibling ? `after ${describe(now.previousElementSibling)}` : `first in ${describe(after)}`;
    found.push({ added: now, element: describe(now), where: now.getAttribute("data-src") ? whereIs(now) : `inside ${whereIs(before)}`, what: `added, ${beside}` });
  }
  for (const [old, now] of pairs) compare(old, now, found);
}

/**
 * Every difference between two canvas pages.
 * @param {string} before the page as exported
 * @param {string} after the page as edited
 * @returns {{ what: string, element: string, where: string, times: number }[]}
 */
export function changesBetween(before, after) {
  const found = [];
  compare(pageOf(before), pageOf(after), found);

  // Taken out in one place and put in at another: moved, perhaps changed on the way.
  for (const change of found) {
    if (!change.added) continue;
    const from = found.find((other) => other.gone && !other.moved && kind(other.gone) === kind(change.added) && squash(other.gone.textContent) === squash(change.added.textContent));
    if (!from) continue;
    from.moved = true;
    change.what = change.what.replace(/^added/, "moved");
    compare(from.gone, change.added, found);
  }

  // The same change to every row of a list is one change.
  const grouped = new Map();
  for (const { what, element, where, moved } of found) {
    if (moved) continue;
    const key = `${what}|${where}`;
    if (grouped.has(key)) grouped.get(key).times += 1;
    else grouped.set(key, { what, element, where, times: 1 });
  }
  return [...grouped.values()];
}

function main(folder) {
  if (!folder) {
    console.error("Which folder? npm run design:changes -- <folder with the canvas's .dc.html files>");
    process.exit(2);
  }
  const files = readdirSync(folder).filter((file) => file.endsWith(".dc.html"));
  const read = (file) => readFileSync(path.join(folder, file), "utf8");
  let total = 0;
  for (const today of files.filter((file) => file.startsWith("Now") && !file.endsWith("Dark.dc.html"))) {
    const play = today === "NowHomeDesktop.dc.html" ? "Main.dc.html" : today.slice("Now".length);
    if (!files.includes(play)) {
      console.log(`\n${play}: not in the folder`);
      continue;
    }
    const changes = changesBetween(read(today), read(play));
    total += changes.length;
    console.log(`\n${play}: ${changes.length === 0 ? "no changes" : `${changes.length} change${changes.length === 1 ? "" : "s"}`}`);
    for (const { what, element, where, times } of changes) console.log(`  ${element}${times > 1 ? ` and ${times - 1} more like it` : ""}\n    ${what}\n    ${where}`);
  }
  const known = new Set(files.filter((file) => file.startsWith("Now")).flatMap((file) => [file, file === "NowHomeDesktop.dc.html" ? "Main.dc.html" : file.slice(3)]));
  for (const file of files) if (!known.has(file)) console.log(`\n${file}: new on the canvas, with nothing to compare it with`);
  console.log(`\n${total} in all.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
