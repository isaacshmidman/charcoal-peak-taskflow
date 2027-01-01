import { describe, expect, it } from "vitest";
import { foundAround, isBlankNote, noteMatches, noteShown, orderNotes, previewOf } from "@/lib/note-list";
import { newSchedule } from "@/lib/schedule";

const note = (id, over = {}) => ({ id, title: id, content_text: "", content_json: "", schedule_json: "", updated_date: "2026-12-01T00:00:00Z", created_date: "2026-12-01T00:00:00Z", ...over });
const ids = (notes) => notes.map((n) => n.id);

describe("the list of notes", () => {
  const a = note("a", { updated_date: "2026-12-03T00:00:00Z", created_date: "2026-12-01T00:00:00Z" });
  const b = note("b", { updated_date: "2026-12-02T00:00:00Z", created_date: "2026-12-02T00:00:00Z" });
  const c = note("c", { updated_date: "2026-12-01T00:00:00Z", pinned: true });

  it("puts pinned first, then the chosen order", () => {
    expect(ids(orderNotes([b, c, a], "changed"))).toEqual(["c", "a", "b"]);
    expect(ids(orderNotes([a, c, b], "begun"))).toEqual(["c", "b", "a"]);
    expect(ids(orderNotes([note("x", { title: "" }), b, a], "title"))).toEqual(["a", "b", "x"]);
  });

  it("keeps the open note where it was while it is written", () => {
    const held = { id: "b", title: "b", updated_date: b.updated_date };
    const written = { ...b, updated_date: "2026-12-09T00:00:00Z" };
    expect(ids(orderNotes([a, written], "changed", held))).toEqual(["a", "b"]);
    expect(ids(orderNotes([a, written], "changed"))).toEqual(["b", "a"]);
  });

  it("shows the words around what a search found", () => {
    const long = note("l", { content_text: `${"before ".repeat(20)}the zebra crossing ${"after ".repeat(20)}` });
    expect(noteMatches(long, "Zebra")).toBe(true);
    expect(foundAround(long, "zebra")).toMatch(/^…before .*the zebra crossing .*…$/);
    expect(foundAround(note("zebra"), "zebra")).toBe("");
  });

  it("can show only the pinned, or only those with a schedule, and finds a note by its tag", () => {
    const plan = note("s", { schedule_json: JSON.stringify(newSchedule()) });
    expect([a, c, plan].filter((n) => noteShown(n, "pinned"))).toEqual([c]);
    expect([a, c, plan].filter((n) => noteShown(n, "scheduled"))).toEqual([plan]);
    expect([a, c, plan].filter((n) => noteShown(n, "all"))).toHaveLength(3);
    expect(noteMatches(note("t", { tags: ["Trip"] }), "trip")).toBe(true);
  });

  it("says nothing under a title on its own, and knows a blank note", () => {
    expect(previewOf(note("t"))).toBe("");
    expect(isBlankNote(note("t", { title: "" }))).toBe(true);
    for (const kept of [{ title: "x" }, { title: "", pinned: true }, { title: "", schedule_json: "{}" }, { title: "", content_json: "{}" }]) {
      expect(isBlankNote(note("t", kept))).toBe(false);
    }
  });
});
