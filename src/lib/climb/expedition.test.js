import { describe, expect, it } from "vitest";
import { campsAt, expeditionOf, expeditionsOf, linesOf, looseSteps, mountainFor, pace, spread, stepsOf, summitPage, timeLeft, whereabouts } from "./expedition";
import { MOUNTAINS } from "./metres";

const TODAY = new Date(2026, 11, 16);
const today = "2026-12-16";
const tag = (name, e = {}) => ({ id: `id-${name}`, name, expedition_json: JSON.stringify({ v: 1, by: "", started: "2026-12-01", reached: "", ...e }) });
const steps = (name, count, done = 0, more = /** @type {(i: number) => object} */ (() => ({}))) => Array.from({ length: count }, (_, i) => ({
  id: `${name}-${i}`, title: `Step ${i + 1}`, tags: [name], order: i, task_type: "one_time",
  status: i < done ? "done" : "todo", completed_at: i < done ? new Date(2026, 11, 3 + i, 12).toISOString() : "", ...more(i),
}));

describe("the mountain", () => {
  it("is higher the more steps there are, up to Everest", () => {
    expect(MOUNTAINS[mountainFor(1)].name).toBe("Vesuvius");
    expect(MOUNTAINS[mountainFor(8)].name).toBe("Mount Fuji");
    expect(MOUNTAINS[mountainFor(500)].name).toBe("Everest");
    const heights = Array.from({ length: 90 }, (_, i) => MOUNTAINS[mountainFor(i + 1)].height);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
  });

  it("has camps along the way, never at the foot or the top, and none on a short one", () => {
    expect(campsAt(3)).toEqual([]);
    expect(campsAt(8)).toEqual([3, 5]);
    for (let n = 0; n < 200; n += 1) {
      const camps = campsAt(n);
      expect(new Set(camps).size).toBe(camps.length);
      expect(camps.every((at) => at > 0 && at < n)).toBe(true);
    }
  });
});

describe("stepsOf", () => {
  it("is every one-off task with the tag: finished ones as they were finished, then by day, then as written", () => {
    const tasks = [
      { id: "late", tags: ["a"], status: "todo", due_date: "2026-12-20", order: 0 },
      { id: "none", tags: ["a"], status: "todo", due_date: "", order: 1 },
      { id: "soon", tags: ["a"], status: "todo", due_date: "2026-12-18", order: 2 },
      { id: "done2", tags: ["a"], status: "done", completed_at: "2026-12-05T10:00:00Z" },
      { id: "done1", tags: ["a"], status: "done", completed_at: "2026-12-04T10:00:00Z" },
      { id: "sub", tags: ["a"], status: "todo", parent_id: "late" },
      { id: "again", tags: ["a"], status: "todo", task_type: "recurring" },
      { id: "other", tags: ["b"], status: "todo" },
      { id: "untagged", status: "todo" },
    ];
    expect(stepsOf("a", tasks).map((t) => t.id)).toEqual(["done1", "done2", "soon", "late", "none"]);
  });
});

describe("expeditionOf", () => {
  it("is nothing for an ordinary tag, or one that can't be read", () => {
    expect(expeditionOf({ id: "1", name: "home", expedition_json: "" }, [], TODAY)).toBeNull();
    expect(expeditionOf({ id: "1", name: "home", expedition_json: "{" }, [], TODAY)).toBeNull();
    expect(expeditionOf({ id: "1", name: "home" }, [], TODAY)).toBeNull();
  });

  it("knows how far up it is, and says so", () => {
    const way = expeditionOf(tag("Move", { by: "2026-12-26" }), steps("Move", 8, 3), TODAY);
    expect(way).toMatchObject({ total: 8, at: 3, left: 5, camp: 1, atTop: false, daysLeft: 10 });
    expect(way.up(8)).toBe(3775);
    expect(whereabouts(way)).toBe("At camp 1");
    expect(timeLeft(way)).toBe("10 days to go");
    const said = (at) => whereabouts(expeditionOf(tag("Move"), steps("Move", 8, at), TODAY));
    expect([0, 1, 4, 6, 8].map(said)).toEqual(["At base camp", "On the way to camp 1", "Between camp 1 and camp 2", "Above camp 2, the last one", "At the top"]);
    expect(whereabouts(expeditionOf(tag("New"), [], TODAY))).toBe("At the foot, with no steps yet");
  });

  it("says how it is going against the summit day", () => {
    const at = (by, done = 3) => { const way = expeditionOf(tag("Move", { by }), steps("Move", 8, done), TODAY); return pace(way, today); };
    // Three in sixteen days: five more take twenty-seven.
    expect(at("2027-01-20")).toBe("Going on like this you're there Jan 12, 2027, 8 days early.");
    expect(at("2026-12-30")).toMatch(/^Going on like this you're there Jan 12, 2027\. 3 a week gets you there on time\.$/);
    expect(at("2026-12-18")).toMatch(/5 steps left this week on time\.$/);
    expect(at("2026-12-10")).toBe("5 steps still to go. Pick a new day, or finish it off.");
    expect(at("", 0)).toBe("");
    expect(at("2026-12-30", 8)).toBe("");
  });
});

it("puts the ones under way first, soonest first, then the ones that got there, latest first", () => {
  const all = [tag("none"), tag("old", { reached: "2026-03-01" }), tag("late", { by: "2027-05-01" }), tag("new", { reached: "2026-10-01" }), tag("soon", { by: "2027-01-01" }), { id: "x", name: "ordinary" }];
  expect(expeditionsOf(all, [], TODAY).map((e) => e.name)).toEqual(["soon", "late", "none", "new", "old"]);
});

describe("spread", () => {
  it("puts the last step on the summit day and the rest evenly before it", () => {
    expect(spread(4, { from: "2026-12-16", by: "2026-12-23" })).toEqual(["2026-12-17", "2026-12-19", "2026-12-21", "2026-12-23"]);
  });

  it("leaves weekends free when asked, if there is a weekday at all", () => {
    const days = spread(9, { from: "2026-12-16", by: "2026-12-28", weekdays: true });
    expect(days.some((d) => [0, 6].includes(new Date(`${d}T12:00`).getDay()))).toBe(false);
    expect(days.at(-1)).toBe("2026-12-28");
    expect(spread(2, { from: "2026-12-19", by: "2026-12-20", weekdays: true })).toEqual(["2026-12-19", "2026-12-20"]);
  });

  it("copes with more steps than days, one day, and no day", () => {
    const many = spread(7, { from: "2026-12-16", by: "2026-12-18" });
    expect(many).toEqual([...many].sort());
    expect(new Set(many).size).toBe(3);
    expect(spread(3, { from: "2026-12-16", by: "2026-12-16" })).toEqual(["2026-12-16", "2026-12-16", "2026-12-16"]);
    expect(spread(3, { from: "2026-12-16", by: "" })).toEqual([]);
  });

  it("only moves the steps without a day and the late ones", () => {
    const way = expeditionOf(tag("Move"), steps("Move", 4, 1, (i) => ({ due_date: ["", "2026-12-10", "2026-12-20", ""][i] })), TODAY);
    expect(looseSteps(way, today).map((t) => t.id)).toEqual(["Move-1", "Move-3"]);
  });
});

it("reads a list the way people write one", () => {
  expect(linesOf("- Buy shoes\n\n2. Run 5 km\n• Rest\n  Sign up  \n3 loaves of bread")).toEqual(["Buy shoes", "Run 5 km", "Rest", "Sign up", "3 loaves of bread"]);
  expect(linesOf(null)).toEqual([]);
});

it("writes the journal's page with every step under the camp it led to", () => {
  const way = expeditionOf(tag("Move", { reached: "2026-12-16" }), steps("Move", 8, 8), TODAY);
  const page = summitPage(way, today);
  expect(page.title).toBe("Move: the summit");
  expect(page.content_text.split("\n")).toEqual(["As high as Mount Fuji, 3,776 m, in 16 days.", "To camp 1", "Step 1", "Step 2", "Step 3", "To camp 2", "Step 4", "Step 5", "To the top", "Step 6", "Step 7", "Step 8"]);
  expect(JSON.parse(page.content_json).content.filter((b) => b.type === "bulletList")).toHaveLength(3);
});
