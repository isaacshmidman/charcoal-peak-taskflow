import { describe, expect, it } from "vitest";
import { tagsOnMap } from "@/lib/climb/map";
import { along, around, DAY_TURN, dayFacing, EDGE, isHidden, landWith, stepAt, SUMMIT, turnBetween, wayUp } from "./land";
import { BY_THEMSELVES, inBounds, MOST_LANTERNS, MOST_TAGS, PLACES, tagsOn, tidyArrangement, weekFaces, withTag, worldFor } from "./world";
import { findsFor } from "@/lib/climb/fetch";
import { glanceOf, lastSevenDays } from "./glance";
import { onMountain, sendOnMountain, whereOnMountain } from "./errand";

const today = new Date(2026, 11, 16);
const task = (id, extra = {}) => ({ id, title: id, status: "todo", due_date: "2026-12-16", task_time: "", tags: [], ...extra });
const stop = (t, extra = {}) => ({ id: t.id, task: t, done: false, late: false, metres: 60, crux: false, ...extra });
const page = (id) => ({ id, name: id, sub: "", to: `/${id}` });
const tag = (name, open, done, late = 0) => ({ name, open, done, late, since: "2026" });
const nothing = { tags: null, spots: {} };
const world = (extra = {}) => worldFor({ pages: Object.keys(PLACES).map(page), tags: [], arrangement: nothing, tagPath: (n) => `/t/${n}`, wayPath: (n) => `/w/${n}`, ...extra });
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

describe("the land", () => {
  const { height } = landWith({ peaks: [{ x: 70, z: 0, r: 14, high: 16, seed: 3 }], flat: [], lake: null, crack: null });

  it("is highest at the summit, has the tag's mountain on it, and goes down into the clouds at its edge", () => {
    expect(height(0, 0)).toBeGreaterThan(SUMMIT * 0.9);
    expect(height(70, 0)).toBeGreaterThan(height(70, 22) + 6);
    expect(height(EDGE + 14, 0)).toBeLessThan(-7);
  });

  it("goes up all the way along each day's path", () => {
    for (let day = 0; day < 7; day += 1) {
      const line = wayUp(day);
      const heights = [0, 0.25, 0.5, 0.75, 1].map((t) => height(...along(line, t)));
      expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    }
  });

  it("hides what is behind the mountain, and nothing in front of it", () => {
    const from = { x: 0, y: 40, z: 150 };
    expect(isHidden(height, from, { x: 0, y: 4, z: -70 }, 40)).toBe(true);
    expect(isHidden(height, from, { x: 0, y: 6, z: 72 }, 40)).toBe(false);
  });

  it("knows which day it is being looked at from, however many times round", () => {
    expect(dayFacing(0)).toBe(0);
    expect(dayFacing(DAY_TURN * 2.1)).toBe(2);
    expect(dayFacing(-DAY_TURN)).toBe(6);
    expect(dayFacing(DAY_TURN + Math.PI * 4)).toBe(1);
    expect(turnBetween(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
  });

  it("puts a day's tasks one above another, inside the path", () => {
    for (const n of [1, 2, 5, 12]) {
      const steps = Array.from({ length: n }, (_, i) => stepAt(i, n));
      expect([...steps].sort((a, b) => a - b)).toEqual(steps);
      expect(steps[0]).toBeGreaterThan(0);
      expect(steps[n - 1]).toBeLessThan(0.95);
    }
  });
});

describe("what stands where", () => {
  it("has a spot for every page, none on top of another", () => {
    const { places } = world();
    expect(places).toHaveLength(12);
    for (const a of places) for (const b of places) if (a !== b) expect(apart(a, b)).toBeGreaterThan(10);
  });

  it("finds room for as many tags as it can have, and joins everything to base camp", () => {
    const tags = Array.from({ length: MOST_TAGS }, (_, i) => tag(`t${i}`, 1, i * 9));
    const { places, trails } = world({ tags });
    const mountains = places.filter((p) => p.kind === "tag");
    expect(mountains).toHaveLength(MOST_TAGS);
    for (const m of mountains) {
      expect(Math.hypot(m.x, m.z)).toBeLessThan(EDGE);
      for (const other of places) if (other !== m) expect(apart(m, other)).toBeGreaterThan(9);
    }
    // More finished, more mountain.
    expect(mountains[15].high).toBeGreaterThan(mountains[1].high);
    const joined = new Set(["home"]);
    for (let i = 0; i < places.length; i += 1) for (const { from, to } of trails) { if (joined.has(from)) joined.add(to); if (joined.has(to)) joined.add(from); }
    expect(places.filter((p) => p.id !== "climb" && !joined.has(p.id))).toEqual([]);
    for (const { points } of trails) for (const [x, z] of points) expect(Math.hypot(x, z)).toBeGreaterThan(49);
  });

  it("puts things where they were moved to, but never moves the summit", () => {
    const { places } = world({ tags: [tag("a", 1, 0)], arrangement: { tags: null, spots: { notes: [80, 10], "tag:a": [0, -90], climb: [30, 30] } } });
    const at = (id) => { const p = places.find((x) => x.id === id); return [p.x, p.z]; };
    expect(at("notes")).toEqual([80, 10]);
    expect(at("tag:a")).toEqual([0, -90]);
    expect(at("climb")).toEqual([0, 0]);
  });

  it("puts the busiest tags on by itself until some are chosen, and then exactly those", () => {
    const all = Array.from({ length: 12 }, (_, i) => tag(`t${i}`, i, 0));
    expect(tagsOn(all, null).on.map((t) => t.name)).toEqual(["t4", "t5", "t6", "t7", "t8", "t9", "t10", "t11"]);
    expect(tagsOn(all, null).on).toHaveLength(BY_THEMSELVES);
    const { on, off } = tagsOn(all, ["t1", "t9", "gone"]);
    expect(on.map((t) => t.name)).toEqual(["t1", "t9"]);
    expect(off).toHaveLength(10);
    expect(tagsOn(all, []).on).toEqual([]);
  });

  it("takes a tag off and puts one on, up to what there is room for", () => {
    expect(withTag(["a", "b"], "a", false)).toEqual(["b"]);
    expect(withTag(["a"], "b", true)).toEqual(["a", "b"]);
    expect(withTag(["a"], "a", true)).toEqual(["a"]);
    const full = Array.from({ length: MOST_TAGS }, (_, i) => `t${i}`);
    expect(withTag(full, "more", true)).toEqual(full);
  });

  it("keeps what is moved on the land and off the big mountain", () => {
    expect(Math.hypot(...inBounds([3, 4]))).toBeCloseTo(50);
    expect(Math.hypot(...inBounds([900, 0]))).toBeCloseTo(EDGE - 6);
    expect(inBounds([60, 20])).toEqual([60, 20]);
    expect(tidyArrangement({ tags: ["a", "a", 3], spots: { notes: [60, 20], home: ["x", 1], tasks: [Infinity, 0] } })).toEqual({ tags: ["a"], spots: { notes: [60, 20] } });
    expect(tidyArrangement(null)).toEqual({ tags: null, spots: {} });
  });
});

describe("the week round it", () => {
  const open = [task("fri", { due_date: "2026-12-18", task_time: "09:00" }), task("fri2", { due_date: "2026-12-18" }), task("far", { due_date: "2027-02-01" })];

  it("has today in front and the six days after it, each with its own tasks in order", () => {
    const route = { stops: [stop(task("done"), { done: true }), stop(task("late"), { late: true })], waiting: 0 };
    const faces = weekFaces(route, open, today);
    expect(faces.map((f) => f.short)).toEqual(["Today", "Thu", "Fri", "Sat", "Sun", "Mon", "Tue"]);
    expect(faces[0].lanterns.map((l) => [l.id, l.done, l.late])).toEqual([["done", true, false], ["late", false, true]]);
    expect(faces[0].count).toBe(1);
    expect(faces[2].lanterns.map((l) => l.id)).toEqual(["fri", "fri2"]);
    expect(faces.reduce((sum, f) => sum + f.lanterns.length, 0)).toBe(4);
    // Friday's are two days round to the right.
    const [x, z] = around(DAY_TURN * 2, 1);
    expect(faces[2].lanterns[0].x * x + faces[2].lanterns[0].z * z).toBeGreaterThan(20);
  });

  it("gives lanterns to what is left before what is done, and counts the rest", () => {
    const stops = [...Array.from({ length: 20 }, (_, i) => stop(task(`d${i}`), { done: true })), ...Array.from({ length: 14 }, (_, i) => stop(task(`o${i}`)))];
    const [face] = weekFaces({ stops, waiting: 3 }, [], today);
    expect(face.lanterns).toHaveLength(MOST_LANTERNS);
    expect(face.lanterns.filter((l) => l.done)).toHaveLength(1);
    expect(face.count).toBe(17);
    expect(face.more).toBe(34 - MOST_LANTERNS + 3);
  });
});

describe("what the glass shows", () => {
  const tasks = [
    task("a", { tags: ["work"] }), task("b", { tags: ["work"], due_date: "2026-12-10" }),
    task("c", { status: "done", tags: ["work"], completed_at: new Date(2026, 11, 15, 12).toISOString() }),
  ];
  const route = { day: "2026-12-16", stops: [stop(tasks[1], { late: true }), stop(tasks[0])], at: 0, waiting: 0, late: 1, name: "Saddle Tooth", top: 300, climbed: 0 };
  const known = { route, faces: weekFaces(route, tasks.slice(0, 2), today), tasks, everything: tasks, notes: null, deleted: null, hidden: new Set(), todayStart: today, minutes: 600, ways: [], finds: findsFor({ tasks, priorities: [], todayStart: today, minutes: 600 }) };
  const facts = (glance) => Object.fromEntries(glance.facts.map((f) => [f.label, f.n]));

  it("counts a tag, today and the week from the same tasks as their pages", () => {
    const [counted] = tagsOnMap([], tasks, "2026-12-16").shown;
    const { places } = world({ tags: [counted] });
    const at = (id) => glanceOf(places.find((p) => p.id === id), known);
    expect(facts(at("tag:work"))).toMatchObject({ "to do": "2", late: "1", done: "1" });
    expect(facts(at("today"))).toMatchObject({ today: "1", late: "1" });
    expect(facts(at("home"))).toMatchObject({ today: "1", late: "1" });
    expect(at("today").line).toBe("Next, b. It has been with you since Thursday.");
    expect(at("home").columns).toHaveLength(7);
    expect(lastSevenDays(tasks, today).map((c) => c.value)).toEqual([0, 0, 0, 0, 0, 1, 0]);
  });

  it("has something to say about every place, before notes and the bin have loaded too", () => {
    for (const place of world({ tags: [tag("work", 2, 1, 1)] }).places) {
      const glance = glanceOf(place, known);
      expect(glance.title).toBe(place.name);
      expect(glance.line.length).toBeGreaterThan(5);
      expect(glance.open).toMatch(/^\w+/);
      expect(JSON.stringify(glance)).not.toMatch(/undefined|NaN|null,"label"/);
    }
  });
});

describe("being sent from the paper map", () => {
  it("goes there on the mountain while it is up, and by its page when it isn't", () => {
    expect(sendOnMountain("notes")).toBe(false);
    const been = [];
    const off = onMountain({ where: () => "home", go: (id) => { been.push(id); return true; } });
    expect(whereOnMountain()).toBe("home");
    expect(sendOnMountain("notes")).toBe(true);
    off();
    expect(been).toEqual(["notes"]);
    expect(sendOnMountain("notes")).toBe(false);
    expect(whereOnMountain()).toBeFalsy();
  });
});
