// @ts-nocheck
import { describe, expect, it } from "vitest";
import { readNewTask } from "@/lib/search-new-task";

const today = new Date(2026, 11, 16); // a Wednesday
const priorities = [{ id: "h", name: "High", order: 1 }];
const read = (typed) => readNewTask(typed, { priorities, known: ["Family"], today });

describe("a task written in the search", () => {
  it("reads a day, a time, tags and a priority, wherever the tags stand", () => {
    const made = read("#family call mum !high friday 5pm #\"long walk\"");
    expect(made.title).toBe("call mum");
    expect(made.fields).toMatchObject({ due_date: "2026-12-18", task_time: "5:00PM", priority_id: "h", tags: ["Family", "long walk"] });
    expect(made.understood).toEqual(["Fri, Dec 18", expect.stringMatching(/5:00/), "#Family", "#long walk", "!High"]);
  });

  it("is for today when no day is said, and leaves what it can't read as words", () => {
    const made = read("fix issue #4 !zzz");
    expect(made.title).toBe("fix issue #4 !zzz");
    expect(made.fields).toEqual({ due_date: "2026-12-16" });
    expect(made.understood).toEqual(["Today"]);
  });

  it("wants a name", () => {
    expect(read("#family")).toBeNull();
  });
});
