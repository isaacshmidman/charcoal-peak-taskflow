import { asBorn, bornWith } from "./born-tags";
import { isBlankNote } from "./note-list";

describe("a note made from a tag's page", () => {
  it("is still blank with only the tag it was born with", () => {
    const note = { id: "n1", title: "", content_text: "", content_json: "", tags: ["home"] };
    expect(isBlankNote(asBorn(note))).toBe(false);
    bornWith("n1", "home");
    expect(isBlankNote(asBorn(note))).toBe(true);
    expect(isBlankNote(asBorn({ ...note, tags: ["home", "keep"] }))).toBe(false);
    expect(isBlankNote(asBorn({ ...note, title: "Words" }))).toBe(false);
  });
});
