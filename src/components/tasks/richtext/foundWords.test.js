import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { buildEditorExtensions } from "./extensions";
import { FoundWords, firstMatch, lightFound } from "./foundWords";

let editor;
afterEach(() => editor?.destroy());
const make = (content) => (editor = new Editor({ extensions: [...buildEditorExtensions(), FoundWords], content }));

describe("the words searched for", () => {
  it("are found where they first are, across bold and past a line break", () => {
    make("<p>One<br>two <strong>ze</strong>bra</p><ul><li><p>zebra again</p></li></ul>");
    const { from, to } = firstMatch(editor.state.doc, "Zebra");
    expect(editor.state.doc.textBetween(from, to)).toBe("zebra");
    expect(from).toBeLessThan(editor.state.doc.content.size / 2);
  });

  it("fall back to one of the words, and to nothing", () => {
    make("<p>the blue rope</p>");
    const { from, to } = firstMatch(editor.state.doc, "rope of mine");
    expect(editor.state.doc.textBetween(from, to)).toBe("rope");
    expect(firstMatch(editor.state.doc, "stove")).toBeNull();
  });

  it("are lit without changing the note, and the light goes", () => {
    let changed = 0;
    make("<p>a zebra</p>");
    editor.on("update", () => (changed += 1));
    const before = JSON.stringify(editor.getJSON());
    const lit = lightFound(editor, "zebra");
    expect(editor.view.dom.querySelector(".note-found")?.textContent).toBe("zebra");
    lit.clear();
    expect(editor.view.dom.querySelector(".note-found")).toBeNull();
    expect(JSON.stringify(editor.getJSON())).toBe(before);
    expect(changed).toBe(0);
  });
});
