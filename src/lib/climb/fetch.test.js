// @ts-nocheck
import { countFetch, fetchesOn, findsFor, isQuick, notToday, sendAway, sentEnough, setNotToday } from "./fetch";

const todayStart = new Date(2026, 11, 16);
const priorities = [{ id: "high", name: "High", order: 1 }, { id: "low", name: "Low", order: 2 }];
const task = (id, extra = {}) => ({ id, title: id, status: "todo", priority_id: "low", due_date: "2026-12-16", task_time: "", ...extra });
const finds = (tasks, minutes = 620) => findsFor({ tasks, priorities, todayStart, minutes });
const order = (tasks, minutes) => finds(tasks, minutes).map(({ task: { id } }) => id);

describe("what the dog brings", () => {
  it("puts what is about to begin first, then what matters most", () => {
    expect(order([
      task("someday", { due_date: "" }),
      task("tonight", { task_time: "7:00PM" }),
      task("today"),
      task("ahead", { due_date: "2026-12-18" }),
      task("late", { due_date: "2026-12-14" }),
      task("today and high", { priority_id: "high" }),
      task("late and high", { due_date: "2026-12-10", priority_id: "high" }),
      task("soon", { task_time: "11:00AM" }),
      task("far", { due_date: "2027-01-20" }),
    ])).toEqual(["soon", "late and high", "today and high", "late", "today", "ahead", "tonight", "someday", "far"]);
  });

  it("never brings what is finished, or part of something else", () => {
    expect(order([task("done", { status: "done" }), task("part", { parent_id: "x" }), task("x")])).toEqual(["x"]);
    expect(finds([])).toEqual([]);
  });

  it("leaves what was told not today, while it stays moved", () => {
    setNotToday("2026-12-16", "a");
    const bring = (a) => findsFor({ tasks: [a, task("b")], priorities, todayStart, minutes: 620, skip: notToday("2026-12-16") }).map((f) => f.task.id);
    expect(bring(task("a", { due_date: "2026-12-17" }))).toEqual(["b"]);
    // Undone, so back on its own day: it may be brought again.
    expect(bring(task("a"))).toEqual(["a", "b"]);
    expect([...notToday("2026-12-17")]).toEqual([]);
  });

  it("knows a quick one: short, with no parts and no long notes", () => {
    const all = [task("plain"), task("parts"), task("part", { parent_id: "parts" })];
    expect(isQuick(all[0], all)).toBe(true);
    expect(isQuick(all[1], all)).toBe(false);
    expect(isQuick(task("long notes", { description: "x".repeat(200) }), all)).toBe(false);
    expect(isQuick(task("call", { task_time: "9:00AM", task_end_time: "9:10AM" }), all)).toBe(true);
    expect(isQuick(task("workshop", { task_time: "9:00AM", task_end_time: "11:00AM" }), all)).toBe(false);
  });

  it("says why, in the person's own words for what matters", () => {
    const why = (extra, minutes) => finds([task("t", extra)], minutes)[0].why;
    expect(why({ task_time: "11:00AM" })).toBe("It's at 11:00, 40 minutes from now.");
    expect(why({ task_time: "10:20AM" })).toBe("It's time for it now.");
    expect(why({ task_time: "10:05AM" })).toBe("It began at 10:05.");
    expect(why({ task_time: "7:00PM" })).toBe("It isn't until 7:00 PM, but it could be done early.");
    expect(why({ due_date: "2026-12-14" })).toBe("It has been with you since Monday.");
    expect(why({ due_date: "2026-11-30", priority_id: "high" })).toBe("It has been with you since Nov 30, and it's marked High.");
    expect(why({ priority_id: "high" })).toBe("It's for today, and it's marked High.");
    expect(why({ due_date: "2026-12-17" })).toBe("It's due tomorrow. You'd be ahead.");
    expect(why({ due_date: "2026-12-18" })).toBe("It's due Friday. You'd be ahead.");
    expect(why({ due_date: "" })).toBe("It has no date, so today is as good as any.");
  });
});

describe("sent away", () => {
  beforeEach(() => localStorage.clear());

  it("twice in a day stays at home until the next", () => {
    sendAway("2026-12-16", "a");
    expect(sentEnough("2026-12-16").has("a")).toBe(false);
    sendAway("2026-12-16", "b");
    sendAway("2026-12-16", "a");
    expect([...sentEnough("2026-12-16")]).toEqual(["a"]);
    expect(sentEnough("2026-12-17").size).toBe(0);
    // A new day starts the count again.
    sendAway("2026-12-17", "a");
    expect(sentEnough("2026-12-17").size).toBe(0);
  });
});

describe("what waits on somebody, and how often it has been", () => {
  it("is never brought, however the tag is typed", () => {
    expect(order([task("a", { tags: ["Waiting"] }), task("b", { tags: ["home"] })])).toEqual(["b"]);
  });

  it("counts the fetches of one day", () => {
    localStorage.clear();
    countFetch("2026-12-16");
    countFetch("2026-12-16");
    expect(fetchesOn("2026-12-16")).toBe(2);
    expect(fetchesOn("2026-12-17")).toBe(0);
  });
});
