// @ts-nocheck
import { describe, expect, it, vi } from "vitest";
import { noteHref, noteIdOf, relinkNote } from "./note-links";

describe("a link from one note to another", () => {
  it("is this app's own address, and nothing else is taken for one", () => {
    expect(noteIdOf(noteHref("note-1"))).toBe("note-1");
    expect(noteIdOf("https://example.com/Notes?note=note-1")).toBeNull();
    expect(noteIdOf(`${window.location.origin}/Settings?note=note-1`)).toBeNull();
    expect(noteIdOf("mailto:a@example.com")).toBeNull();
  });

  it("follows a note brought back under a new id, in the other notes only", () => {
    const doc = (id) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "see", marks: [{ type: "link", attrs: { href: noteHref(id) } }] }] }] });
    const notes = [{ id: "a", content_json: doc("old") }, { id: "b", content_json: doc("older") }, { id: "open", content_json: doc("old") }];
    const update = vi.fn().mockResolvedValue();
    relinkNote({ from: "old", to: "new", queryClient: { getQueryData: () => notes }, update, openId: "open" });
    expect(update.mock.calls).toEqual([["a", { content_json: doc("new") }]]);
  });
});
