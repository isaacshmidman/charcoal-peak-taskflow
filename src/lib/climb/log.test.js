import { describe, expect, it } from "vitest";
import { withEntry } from "./log";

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
