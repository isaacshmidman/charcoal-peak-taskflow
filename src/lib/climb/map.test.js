import { describe, expect, it } from "vitest";
import { worldFor } from "@/lib/world/world";
import { grown, mapFor, placeOf, ROOM, tagsOnMap, trailsOf, wayBetween } from "./map";

const ALL = ["home", "today", "climb", "tasks", "completed", "calendar", "notes", "camp", "expeditions", "range", "settings", "deleted"];
const NAMES = { deleted: "Recently deleted", climb: "Kettle Peak" };
const pages = ALL.map((id) => ({ id, name: NAMES[id] || id, sub: "", to: `/${id}` }));
const tag = (name, i = 0, more = {}) => ({ name, since: `2026-01-${String(i + 1).padStart(2, "0")}`, open: 3, done: 10 * i, late: 0, ...more });
const landOf = ({ tags = [], on = pages, spots = {} } = {}) => worldFor({ pages: on, tags, arrangement: { tags: null, spots }, tagPath: (t) => `/Active?tag=${t}`, wayPath: (t) => `/w/${t}` });
/** @param {any} [given] */
const make = ({ width = 1400, height = 820, ...land } = {}) => mapFor({ width, height, land: landOf(land) });
const SCREENS = [[1400, 820], [1900, 1040], [1024, 700], [780, 1140], [378, 830], [830, 370]];

describe("tagsOnMap", () => {
  const today = "2026-12-16";
  const task = (tags, more = {}) => ({ tags, status: "todo", created_date: "2026-05-01", ...more });

  it("counts what is open, done and late for each tag, and leaves out tags nobody uses", () => {
    const { shown } = tagsOnMap([{ name: "work", created_date: "2026-01-01" }, { name: "empty", created_date: "2026-01-02" }], [
      task(["work"]), task(["work"], { due_date: "2026-12-10" }), task(["work"], { due_date: today }), task(["work"], { status: "done" }), task(["work"], { parent_id: "x" }), task(["new"]), task(undefined),
    ], today);
    expect(shown).toEqual([{ name: "work", since: "2026-01-01", open: 3, done: 1, late: 1 }, { name: "new", since: "2026-05-01", open: 1, done: 0, late: 0 }]);
  });

  it("has room for the most used, and keeps the oldest first so a new tag moves nothing", () => {
    const saved = Array.from({ length: ROOM + 3 }, (_, i) => ({ name: `t${i}`, created_date: `2026-01-${String(i + 1).padStart(2, "0")}` }));
    const tasks = saved.flatMap((t, i) => (i < 3 ? [task([t.name])] : [task([t.name]), task([t.name])]));
    const { shown, rest } = tagsOnMap(saved, tasks, today);
    expect(shown.map((t) => t.name)).toEqual(saved.slice(3).map((t) => t.name));
    expect(rest.map((t) => t.name)).toEqual(["t0", "t1", "t2"]);
  });
});

describe("mapFor", () => {
  it("puts every page and tag on the sheet, apart from each other, on any screen", () => {
    for (const [width, height] of SCREENS) {
      for (const count of [0, 1, 7, ROOM]) {
        const tags = Array.from({ length: count }, (_, i) => tag(`t${i}`, i));
        const sheet = make({ width, height, tags });
        expect(sheet.places).toHaveLength(ALL.length + count);
        expect(sheet.H).toBeGreaterThanOrEqual(height);
        for (const p of sheet.places) {
          expect(p.x, `${p.id} across`).toBeGreaterThan(24);
          expect(p.x, `${p.id} across`).toBeLessThan(sheet.W - 24);
          expect(p.y, `${p.id} down`).toBeGreaterThan(40);
          expect(p.y, `${p.id} down`).toBeLessThan(sheet.H - 40);
        }
        sheet.places.forEach((a, i) => sheet.places.slice(i + 1).forEach((b) => {
          expect(Math.abs(a.x - b.x) >= 87 || Math.abs(a.y - b.y) >= 89, `${a.id} and ${b.id} at ${width}x${height}, ${count} tags`).toBe(true);
        }));
      }
    }
  });

  it("is the mountain's own land: everything on the same side of everything, wherever it was moved to", () => {
    const tags = Array.from({ length: 9 }, (_, i) => tag(`t${i}`, i));
    for (const spots of [{}, { notes: [80, 10], "tag:t2": [0, -90], calendar: [-70, -40] }]) {
      const land = landOf({ tags, spots });
      for (const [width, height] of SCREENS) {
        const sheet = mapFor({ width, height, land });
        const on = new Map(sheet.places.map((p) => [p.id, p]));
        for (const a of land.places) for (const b of land.places) {
          const say = `${a.id} and ${b.id} at ${width}x${height}`;
          if (b.x - a.x > 60) expect(on.get(b.id).x, say).toBeGreaterThan(on.get(a.id).x);
          if (b.z - a.z > 50) expect(on.get(b.id).y, say).toBeGreaterThan(on.get(a.id).y);
        }
      }
    }
  });

  it("keeps every tag where it was when another is added", () => {
    const tags = Array.from({ length: 6 }, (_, i) => tag(`t${i}`, i));
    const before = make({ tags: tags.slice(0, 5) }).places.filter((p) => p.kind === "tag");
    const after = make({ tags }).places.filter((p) => p.kind === "tag");
    before.forEach((p, i) => expect([after[i].x, after[i].y]).toEqual([p.x, p.y]));
  });

  it("makes a mountain bigger with what is finished on it", () => {
    expect(grown(0)).toBe(0);
    expect(grown(20)).toBeLessThan(grown(200));
    const [small, big] = make({ tags: [tag("a", 0), tag("b", 9)] }).places.filter((p) => p.kind === "tag");
    expect(big.r).toBeGreaterThan(small.r);
    expect(big.high).toBeGreaterThan(small.high);
  });

  it("leaves the climb's places off for someone who turned it off", () => {
    const sheet = make({ on: pages.filter((p) => ["home", "today", "tasks"].includes(p.id)) });
    expect(sheet.places.map((p) => p.id)).toEqual(["home", "today", "tasks"]);
    expect(sheet.lakes).toEqual([]);
  });
});

describe("the trails", () => {
  it("reach every place from every other", () => {
    const { places, trails } = make({ tags: Array.from({ length: 9 }, (_, i) => tag(`t${i}`, i)) });
    expect(trails).toHaveLength(places.length - 1);
    for (const a of places) for (const b of places) {
      const way = wayBetween(trails, a.id, b.id);
      if (a === b) { expect(way).toEqual([]); continue; }
      expect(Math.hypot(way[0][0] - a.x, way[0][1] - a.y)).toBeLessThan(0.01);
      expect(Math.hypot(way.at(-1)[0] - b.x, way.at(-1)[1] - b.y)).toBeLessThan(0.01);
    }
  });

  it("are none on an empty sheet, and there is no way to a place that isn't on it", () => {
    expect(trailsOf([])).toEqual([]);
    expect(wayBetween(make().trails, "home", "tag:nobody")).toEqual([]);
  });
});

it("knows which place a page is", () => {
  expect(placeOf("/Home", "")).toBe("home");
  expect(placeOf("/Groupings", "")).toBe("tasks");
  expect(placeOf("/Active", "?tag=work")).toBe("tag:work");
  expect(placeOf("/Mountain", "?to=Run%20a%20marathon")).toBe("tag:Run a marathon");
  expect(placeOf("/Mountain", "?view=camp")).toBe("camp");
  expect(placeOf("/Mountain", "")).toBe("climb");
  expect(placeOf("/Somewhere", "")).toBe("home");
});
