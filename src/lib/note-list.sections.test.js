// @ts-nocheck
import { describe, expect, it } from "vitest";
import { noteSections, noteShown, noteTags, orderNotes, previewOf, showTag } from "@/lib/note-list";

// A Wednesday.
const today = new Date(2026, 11, 16);
const note = (id, day, over = {}) => ({ id, title: id, updated_date: new Date(2026, 11, day, 12).toISOString(), created_date: new Date(2026, 10, 1, 12).toISOString(), ...over });
const how = { order: "changed", show: "all", today, weekStartsOn: 1 };
const said = (sections) => sections.map((s) => `${s.label}: ${s.notes.map((n) => n.id).join(" ")}`);

describe("the headings of the list of notes", () => {
  const notes = [note("now", 16), note("yday", 15), note("mon", 14), note("last", 9), note("early", 2), note("pin", 1, { pinned: true })];

  it("are pinned, then by when each was last changed", () => {
    expect(said(noteSections(orderNotes(notes, "changed"), how))).toEqual([
      "Pinned: pin", "Today: now", "Yesterday: yday", "This week: mon", "Last week: last", "This month: early",
    ]);
  });

  it("are only Pinned and Others by name, and none with nothing pinned", () => {
    expect(said(noteSections(orderNotes(notes.slice(4), "title"), { ...how, order: "title" }))).toEqual(["Pinned: pin", "Others: early"]);
    expect(noteSections(notes.slice(0, 2), { ...how, order: "title" }).map((s) => s.label)).toEqual([""]);
    expect(noteSections([notes[5]], { ...how, show: "pinned" }).map((s) => s.label)).toEqual([""]);
  });

  it("keep the open note where it was while it is written", () => {
    const held = { id: "last", title: "last", updated_date: notes[3].updated_date };
    const changed = notes.map((n) => (n.id === "last" ? { ...n, updated_date: note("x", 16).updated_date } : n));
    expect(noteSections(orderNotes(changed, "changed", held), { ...how, held }).find((s) => s.label === "Last week").notes.map((n) => n.id)).toEqual(["last"]);
  });
});

describe("one tag's notes", () => {
  it("are those that wear it, from the tags the notes wear", () => {
    const notes = [note("a", 1, { tags: ["work", "Trip"] }), note("b", 1, { tags: [] }), note("c", 1, { tags: ["work"] })];
    expect(noteTags(notes)).toEqual(["Trip", "work"]);
    expect(notes.filter((n) => noteShown(n, showTag("work"))).map((n) => n.id)).toEqual(["a", "c"]);
  });
});

describe("a note without a title", () => {
  it("shows what follows its name, unless the name had to cut it short", () => {
    expect(previewOf({ content_text: "Milk\nEggs" })).toBe("Eggs");
    expect(previewOf({ content_text: "Milk" })).toBe("");
    const long = "Remember to bring the blue rope, the spare gloves and the stove";
    expect(previewOf({ content_text: long })).toBe(long);
  });

  it("is sorted by its first words", () => {
    const notes = [{ id: "z", title: "Zebra" }, { id: "a", title: "", content_text: "apple" }, { id: "none", title: "" }];
    expect(orderNotes(notes, "title").map((n) => n.id)).toEqual(["a", "z", "none"]);
  });
});
