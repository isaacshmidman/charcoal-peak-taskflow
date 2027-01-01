import { describe, expect, it } from "vitest";
import { parseWhen, readWhen } from "./title-when";

// Thursday, Dec 17, 2026.
const today = new Date(2026, 11, 17, 10, 0);
const read = (/** @type {string} */ title) => parseWhen(title, today);
const day = (/** @type {string} */ words) => read(`call mum ${words}`)?.date;

describe("a day at the end of a title", () => {
  it.each([
    ["today", "2026-12-17"], ["tomorrow", "2026-12-18"], ["friday", "2026-12-18"], ["Fri", "2026-12-18"],
    ["thursday", "2026-12-24"], ["this thursday", "2026-12-17"], ["next monday", "2026-12-21"], ["on sunday", "2026-12-20"],
    ["on sun", "2026-12-20"], ["next sat", "2026-12-19"], ["next week", "2026-12-21"], ["in 3 weeks", "2027-01-07"],
    ["in 2 days", "2026-12-19"], ["in a month", "2027-01-17"], ["jan 14", "2027-01-14"], ["January 14th", "2027-01-14"],
    ["14 jan", "2027-01-14"], ["on may 3", "2027-05-03"], ["dec 24, 2028", "2028-12-24"],
  ])("reads %s", (words, expected) => {
    expect(day(words)).toBe(expected);
    expect(read(`call mum ${words}`)?.title).toBe("call mum");
  });
});

describe("a time at the end of a title", () => {
  it.each([
    ["5pm", "5:00PM"], ["at 5 pm", "5:00PM"], ["5:30 pm", "5:30PM"], ["17:00", "5:00PM"], ["09:15", "9:15AM"],
    ["12am", "12:00AM"], ["at noon", "12:00PM"],
  ])("reads %s, stored the app's way", (words, expected) => {
    expect(read(`call mum ${words}`)).toEqual({ title: "call mum", date: "", time: expected });
  });

  it("reads a day and a time in either order", () => {
    const both = { title: "call mum", date: "2026-12-18", time: "5:00PM" };
    expect(read("call mum friday 5pm")).toEqual(both);
    expect(read("call mum 5pm friday")).toEqual(both);
    expect(read("call mum on friday at 5pm")).toEqual(both);
    expect(read("call mum at 5pm on fri")).toEqual(both);
  });
});

describe("ordinary words are never offered", () => {
  it.each([
    "we may", "may the best one win", "sit in the sun", "feed the cat that sat", "they wed", "the sun is out today maybe",
    "friday", "tomorrow", "5pm", "call mum friday please", "water plants every friday", "ring before 5pm",
    "the day after tomorrow", "shifts 3-5pm", "read John 3:16", "meet me at 5", "buy 14 eggs", "feb 30", "lunch noon",
    "march on", "version 2.5", "mondays",
  ])("%s", (title) => {
    expect(read(title)).toBeNull();
  });
});

describe("every weekday at the end of a title", () => {
  it.each([
    ["stand up every weekday", "", ""],
    ["stand up every weekday at 9am", "", "9:00AM"],
    ["stand up 9am every weekday", "", "9:00AM"],
    ["stand up every week day tomorrow", "2026-12-18", ""],
  ])("reads %s", (title, date, time) => {
    expect(read(title)).toEqual({ title: "stand up", date, time, repeat: "weekdays" });
  });

  it("needs a name left over, and says nothing of other repeats", () => {
    expect(read("every weekday")).toBeNull();
    expect(read("water plants every friday")).toBeNull();
    expect(read("call mum friday")).not.toHaveProperty("repeat");
  });
});

describe("the words each part was read from", () => {
  it("are given in the title's order, so any can be left as words", () => {
    const parts = readWhen("call mum tomorrow at 5pm", new Date(2026, 11, 16));
    expect(parts?.title).toBe("call mum");
    expect(parts?.pieces).toEqual([{ kind: "date", words: "tomorrow" }, { kind: "time", words: "at 5pm" }]);
  });
});
