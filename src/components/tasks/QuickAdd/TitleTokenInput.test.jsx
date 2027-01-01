// @ts-nocheck
import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import TitleTokenInput from "./TitleTokenInput";

/**
 * Enter in a form's title field means "done" — the record is already
 * autosaved, so the key just finishes and closes. The cases that must NOT
 * finish are the interesting ones: the token dropdown owns Enter while it's
 * open, and a modified Enter belongs to the form's own Mod+Enter handler
 * (firing both would commit twice).
 */

const SAVED_TAGS = [{ id: "t1", name: "family" }];
const GRAMMAR = { tags: true, priority: false };

function Harness({ onEnter, initial = "", onForm }) {
  const [form, setForm] = useState({ title: initial, tags: [] });
  onForm?.(form);
  return (
    <TitleTokenInput
      form={form}
      setForm={setForm}
      grammar={GRAMMAR}
      savedTags={SAVED_TAGS}
      testid="title"
      onEnter={onEnter}
    />
  );
}

/** Type into the controlled input and park the caret at the end, the way a
 *  real keystroke does (the hook reads selectionStart on keyup). */
const typeInto = (input, value) => {
  fireEvent.change(input, { target: { value } });
  input.setSelectionRange(value.length, value.length);
  fireEvent.keyUp(input, { key: value.slice(-1) || "a" });
};

describe("TitleTokenInput — Enter finishes the form", () => {
  it("calls onEnter on a plain Enter", () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    const input = screen.getByTestId("title");
    typeInto(input, "Buy milk");

    fireEvent.keyDown(input, { key: "Enter" });

    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it("does not call onEnter while the token dropdown is open — Enter accepts the tag instead", () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    const input = /** @type {HTMLInputElement} */ (screen.getByTestId("title"));
    typeInto(input, "Call mom #fam");

    // The dropdown is showing the matching saved tag.
    expect(screen.getByText("family")).toBeTruthy();

    fireEvent.keyDown(input, { key: "Enter" });

    expect(onEnter).not.toHaveBeenCalled();
    // The token was consumed out of the title, not left as literal text.
    expect(input.value).not.toContain("#fam");
  });

  it("leaves Mod+Enter and Shift+Enter alone", () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    const input = screen.getByTestId("title");
    typeInto(input, "Buy milk");

    fireEvent.keyDown(input, { key: "Enter", metaKey: true });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });

    expect(onEnter).not.toHaveBeenCalled();
  });

  it("is inert without an onEnter handler", () => {
    render(<Harness onEnter={undefined} />);
    const input = screen.getByTestId("title");
    typeInto(input, "Buy milk");

    expect(() => fireEvent.keyDown(input, { key: "Enter" })).not.toThrow();
  });
});

describe("TitleTokenInput — taking the tag being typed", () => {
  const typed = (value) => {
    let form;
    render(<Harness onEnter={vi.fn()} onForm={(f) => { form = f; }} />);
    const input = /** @type {HTMLInputElement} */ (screen.getByTestId("title"));
    typeInto(input, value);
    return { input, form: () => form };
  };

  it.each(["Tab", "Enter"])("%s takes a new tag, which the list names", (key) => {
    const { input, form } = typed("Post it #errand");
    expect(screen.getByText("new tag")).toBeTruthy();
    fireEvent.keyDown(input, { key });
    expect(form().tags).toEqual(["errand"]);
    expect(input.value).toBe("Post it ");
  });

  it("a comma takes what was typed", () => {
    const { input, form } = typed("Post it #fam");
    fireEvent.change(input, { target: { value: "Post it #fam,", selectionStart: 13 } });
    expect(form().tags).toEqual(["fam"]);
    expect(input.value).toBe("Post it ");
  });

  it("offers nothing for a number", () => {
    const { input, form } = typed("Fix issue #4");
    expect(screen.queryByTestId("quickadd-autocomplete")).toBeNull();
    fireEvent.change(input, { target: { value: "Fix issue #4 ", selectionStart: 13 } });
    expect(form().title).toBe("Fix issue #4 ");
  });
});
