import { describe, expect, it } from "vitest";
import { noteName } from "@/lib/note-name";
import { newSchedule, setSlotText } from "@/lib/schedule";

describe("noteName", () => {
  it("is the title, when there is one", () => {
    expect(noteName({ title: "  Packing  ", content_text: "Rope" })).toBe("Packing");
  });

  it("is the first line with words in it otherwise", () => {
    expect(noteName({ title: "  ", content_text: "\n\n  Take   the long way\nround" })).toBe("Take the long way");
  });

  it("cuts a long line between words", () => {
    const name = noteName({ content_text: "Remember to bring the blue rope, the spare gloves and the stove" });
    expect(name).toBe("Remember to bring the blue rope, the spare…");
    expect(noteName({ content_text: "a".repeat(200) })).toBe(`${"a".repeat(48)}…`);
  });

  it("goes by what a schedule says, not by the words put away under it", () => {
    const { schedule } = setSlotText(newSchedule({}), 9, "Stand-up");
    expect(noteName({ content_text: "Old words", schedule_json: JSON.stringify(schedule) })).toBe("Stand-up");
  });

  it("falls back when there are no words at all", () => {
    expect(noteName({ title: "", content_text: "  \n " })).toBe("New note");
    expect(noteName(undefined, "Empty note")).toBe("Empty note");
  });
});
