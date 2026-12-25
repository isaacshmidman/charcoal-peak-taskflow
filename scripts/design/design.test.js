/* @vitest-environment node */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { artboard, layout } from "./canvas.mjs";
import { changesBetween } from "./changes.mjs";
import { tokensFrom } from "./system.mjs";

const canvasPage = (body) => `<html><body><x-dc>\n<helmet><style>body{margin:0}</style></helmet>\n${body}\n</x-dc></body></html>`;
const row = (name, extra = "") => `<li class="px-3" data-src="src/Row.jsx:4" data-used="src/pages/Today.jsx:9"${extra}><span data-src="src/Row.jsx:5">${name}</span></li>`;
const list = (...rows) => canvasPage(`<ul data-src="src/pages/Today.jsx:8">${rows.join("")}</ul>`);
const between = (before, after) => changesBetween(before, after).map(({ what, where, times }) => ({ what, where, times }));

describe("what changed on the canvas", () => {
  it("says nothing about a page that is only laid out differently in its file", () => {
    expect(between(list(row("One"), row("Two")), list(row("One"), "\n  ", row("Two")))).toEqual([]);
  });

  it("names the line that draws a restyled element, and a change to every row once", () => {
    const restyled = ' style="background: url(a;b); padding: 12px"';
    expect(between(list(row("One"), row("Two")), list(row("One", restyled), row("Two", restyled)))).toEqual([
      { what: "background: (not set) → url(a;b)", where: "src/Row.jsx:4 (used at src/pages/Today.jsx:9)", times: 2 },
      { what: "padding: (not set) → 12px", where: "src/Row.jsx:4 (used at src/pages/Today.jsx:9)", times: 2 },
    ]);
  });

  it("tells new words, a removed row, a moved row and a new element apart", () => {
    const before = list(row("One"), row("Two"), row("Three"));
    expect(between(before, list(row("One"), row("Second"), row("Three")))).toEqual([
      { what: "text: “Two” → “Second”", where: "src/Row.jsx:5", times: 1 },
    ]);
    expect(between(before, list(row("One"), row("Three")))).toEqual([
      { what: "removed", where: "src/Row.jsx:4 (used at src/pages/Today.jsx:9)", times: 1 },
    ]);
    expect(between(before, list(row("Three"), row("One"), row("Two")))).toEqual([
      { what: "moved, first in <ul> “ThreeOneTwo”", where: "src/Row.jsx:4 (used at src/pages/Today.jsx:9)", times: 1 },
    ]);
    expect(between(before, list(row("One"), "<hr>", row("Two"), row("Three")))).toEqual([
      { what: "added, after <li> “One”", where: "inside src/pages/Today.jsx:8", times: 1 },
    ]);
  });
});

describe("links on the canvas", () => {
  it("go to the artboard of the view they open, or else of its page, in the same set and size", () => {
    const [desktop, phone] = [{ name: "Desktop", width: 1440 }, { name: "Phone", width: 390 }];
    const html = '<a href="/Climb?view=camp&amp;from=today">Camp</a><a href="/Climb?view=wall">Wall</a><a href="/Notes?note=1">Notes</a><a href="/help">Help</a>';
    const boards = layout([desktop, phone].flatMap((screen) => [
      { name: "Climb", path: "/Climb" }, { name: "Camp", path: "/Climb?view=camp&from=today" }, { name: "Notes", path: "/Notes" },
    ].map((page) => ({ page, screen, html, rules: "", height: 844 }))));
    const linksOn = (name) => [...artboard(boards.find((board) => board.name === name), { namespace: "z", boards }).matchAll(/<a href="([^"]*)"/g)].map(([, href]) => href);
    expect(linksOn("NotesDesktop")).toEqual(["CampDesktop.dc.html", "ClimbDesktop.dc.html", "NotesDesktop.dc.html", "#"]);
    expect(linksOn("NowNotesPhone")).toEqual(["NowCampPhone.dc.html", "NowClimbPhone.dc.html", "NowNotesPhone.dc.html", "#"]);
  });
});

describe("the tokens Claude Design gets", () => {
  const tokens = tokensFrom(readFileSync("src/styles/zephyrly.css", "utf8"));
  const colour = (name) => tokens.color.tokens.find((token) => token.name === name);

  it("are the code's colours, in both themes", () => {
    expect(colour("sun-400").value).toEqual({ light: "#ffc84a" });
    expect(colour("surface-page").value).toEqual({ light: "{ink-50}", dark: "{night-card}" });
  });

  it("only point at colours that exist, and never use a name twice", () => {
    const names = tokens.color.tokens.map((token) => token.name);
    const pointed = tokens.color.tokens.flatMap(({ value }) => Object.values(value)).filter((value) => value.startsWith("{"));
    expect(pointed.filter((value) => !names.includes(value.slice(1, -1)))).toEqual([]);
    const all = [tokens.color, tokens.spacing, tokens.radius, tokens.shadow].flatMap((family) => family.tokens.map((token) => token.name));
    expect(all.length).toBe(new Set(all).size);
  });
});
