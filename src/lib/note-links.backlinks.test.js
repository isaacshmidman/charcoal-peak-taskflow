import { describe, expect, it } from "vitest";
import { goingOnFrom, linkingTo, noteHref } from "@/lib/note-links";

const linkDoc = (href) => JSON.stringify({ type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "there", marks: [{ type: "link", attrs: { href } }] }] }] }] }] });

describe("the notes that link to one", () => {
  it("are found by their links, the last changed first, not by the words", () => {
    const notes = [
      { id: "a", content_json: "" },
      { id: "old", content_json: linkDoc(noteHref("a")), updated_date: "2026-01-01" },
      { id: "new", content_json: linkDoc(noteHref("a")), updated_date: "2026-02-01" },
      { id: "other", content_json: linkDoc(noteHref("ab")) },
      { id: "words", content_json: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: noteHref("a") }] }] }) },
      { id: "away", content_json: linkDoc("https://elsewhere.example/Notes?note=a") },
      { id: "broken", content_json: "{ a" },
    ];
    expect(linkingTo(notes, "a").map((n) => n.id)).toEqual(["new", "old"]);
  });
});

describe("going on from a full note", () => {
  it("links back to it", () => {
    const made = goingOnFrom({ id: "a" }, "Trip");
    expect(made.content_text).toBe("Goes on from Trip");
    expect(linkingTo([{ id: "b", ...made }], "a")).toHaveLength(1);
  });

  it("only names a note that has no lasting address yet", () => {
    expect(goingOnFrom({ id: "offline_1" }, "Trip").content_json).not.toContain("href");
  });
});
