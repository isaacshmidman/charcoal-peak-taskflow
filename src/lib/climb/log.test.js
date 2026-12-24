import { describe, expect, it } from "vitest";
import { newPage, pageOf, pageTitle, withEntry } from "./log";

const entry = { head: "Wed, Dec 16, 2026, Kettle Peak, 420 m", line: "  Good one.  " };
const texts = (note) => JSON.parse(note.content_json).content.map((block) => (block.content || []).map((c) => c.text).join(""));

describe("withEntry", () => {
  it("starts the log", () => {
    const note = withEntry(null, entry);
    expect(texts(note)).toEqual([entry.head, "Good one."]);
    expect(note.content_text).toBe(`${entry.head}\n\nGood one.`);
  });

  it("puts the newest at the top and keeps everything that was there, however it was written", () => {
    const before = { content_json: JSON.stringify({ type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Mine" }] }] }), content_text: "Mine" };
    const note = withEntry(before, entry);
    expect(texts(note)).toEqual([entry.head, "Good one.", "Mine"]);
    expect(JSON.parse(note.content_json).content[2].type).toBe("heading");
    expect(note.content_text.endsWith("Mine")).toBe(true);
  });

  it("keeps the lines of a note that is only plain text, or whose rich text can't be read", () => {
    expect(texts(withEntry({ content_text: "One\nTwo" }, entry)).slice(2)).toEqual(["One", "Two"]);
    expect(texts(withEntry({ content_json: "{", content_text: "One" }, entry)).slice(2)).toEqual(["One"]);
  });
});

describe("today's page of the journal", () => {
  const day = new Date(2026, 11, 23, 9);

  it("is called after the day, and found again only if it was begun on it", () => {
    expect(pageTitle(day)).toBe("Wednesday, December 23");
    const old = { id: "old", title: pageTitle(day), created_date: new Date(2020, 11, 23, 9).toISOString() };
    const now = { id: "now", title: pageTitle(day), created_date: new Date(2026, 11, 23, 7).toISOString() };
    expect(pageOf([old, now], day)).toBe(now);
    expect(pageOf([old], day)).toBeNull();
  });

  it("begins with what has been climbed so far, and room to write", () => {
    const page = newPage(day, { name: "Kettle Peak", climbed: 1240, done: ["Post the letter", "Run"] });
    const blocks = JSON.parse(page.content_json).content;
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "bulletList", "paragraph"]);
    expect(blocks[0].content[0].text).toBe("Kettle Peak, 1,240 m");
    expect(page.content_text).toBe("Kettle Peak, 1,240 m\nPost the letter\nRun");
  });

  it("is a blank one with nothing climbed, or with the climb turned off", () => {
    expect(newPage(day, { name: "Kettle Peak", climbed: 0, done: [] })).toEqual({ title: "Wednesday, December 23", content_json: "", content_text: "" });
    expect(newPage(day, null).content_json).toBe("");
  });
});
