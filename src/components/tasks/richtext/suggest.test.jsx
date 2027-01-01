import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { buildEditorExtensions } from "./extensions";
import { Suggest, suggestKey } from "./suggest";
import SuggestMenu from "./SuggestMenu";

/** @type {Editor | undefined} */
let editor;
const make = (content = "") => {
  const element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({ element, extensions: [...buildEditorExtensions(), Suggest], content });
  return editor;
};
const asking = () => suggestKey.getState(editor.state);
/** One character at a time, as typing arrives. */
const type = (text) => {
  for (const char of text) act(() => { editor.view.dispatch(editor.state.tr.insertText(char)); });
};
const press = (key) => act(() => { fireEvent.keyDown(editor.view.dom, { key }); });

afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.innerHTML = "";
});

describe("what typing asks for", () => {
  it("a slash on an empty line, narrowed as more is typed", () => {
    make();
    type("/");
    expect(asking()).toMatchObject({ kind: "blocks", query: "" });
    type("che");
    expect(asking()).toMatchObject({ kind: "blocks", query: "che" });
  });

  it("not a slash in the middle of words, nor one already there when a note opens", () => {
    make("<p>and</p>");
    editor.commands.setTextSelection(4);
    type("/or");
    expect(asking()).toBeNull();
    editor.destroy();
    make("<p>/</p><p>[[</p>");
    editor.commands.setTextSelection(2);
    expect(asking()).toBeNull();
  });

  it("[[ anywhere in a line, until the brackets are closed", () => {
    make("<p>see </p>");
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    type("[[Gro");
    expect(asking()).toMatchObject({ kind: "notes", query: "Gro" });
    type("]");
    expect(asking()).toBeNull();
  });

  it("goes when the caret leaves", () => {
    make("<p>one</p><p></p>");
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    type("/");
    expect(asking()).not.toBeNull();
    act(() => { editor.commands.setTextSelection(2); });
    expect(asking()).toBeNull();
  });
});

describe("the list of them", () => {
  const items = (kind, query) =>
    ["Heading", "Quote"]
      .filter((label) => label.toLowerCase().startsWith(query))
      .map((label) => ({ id: label, label, run: (ed) => ed.chain().focus().setBlockquote().run() }));

  it("is picked with the keys, and the slash goes", () => {
    make();
    const run = vi.fn();
    render(<SuggestMenu editor={editor} items={(kind, query) => items(kind, query).map((item) => ({ ...item, run: item.label === "Quote" ? (ed) => { run(); item.run(ed); } : item.run }))} />);
    type("/");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    press("ArrowDown");
    press("Enter");
    expect(run).toHaveBeenCalledOnce();
    expect(editor.getText().trim()).toBe("");
    expect(editor.isActive("blockquote")).toBe(true);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("is put away by Escape and leaves the words", () => {
    make();
    render(<SuggestMenu editor={editor} items={items} />);
    type("/qu");
    press("Escape");
    expect(screen.queryByRole("listbox")).toBeNull();
    type("o");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(editor.getText()).toBe("/quo");
  });
});
