// @ts-nocheck
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import NoteSidebar from "./NoteSidebar";
import { useChoosing } from "@/hooks/useChoosing";
import { rowKey } from "@/lib/row-keys";
import { MemoryRouter } from "react-router-dom";

const note = (id, over = {}) => ({ id, title: id, content_text: "", schedule_json: "", tags: [], updated_date: "2026-12-01T00:00:00Z", created_date: "2026-12-01T00:00:00Z", ...over });
const some = [note("one"), note("two"), note("three", { tags: ["trip"] })];

function List({ notes = some, ...props }) {
  const picked = useChoosing(notes);
  return (
    <>
      <NoteSidebar notes={notes} picked={picked} onSelect={() => {}} onDelete={() => {}} onPin={() => {}} {...props} />
      <output>{picked.chosen.map((n) => n.id).join(",")}</output>
    </>
  );
}
const show = (props) => render(<MemoryRouter><List {...props} /></MemoryRouter>);
const row = (id) => screen.getByTestId(`note-row-${id}`);
const chosen = () => screen.getByRole("status").textContent;

describe("the list of notes", () => {
  it("chooses with Shift-press, a second taking everything between", () => {
    const onSelect = vi.fn();
    show({ onSelect });
    fireEvent.click(row("one"), { shiftKey: true });
    fireEvent.click(row("three"), { shiftKey: true });
    expect(chosen()).toBe("one,two,three");
    fireEvent.click(row("two"));
    expect(chosen()).toBe("one,three");
    expect(onSelect).not.toHaveBeenCalled();
    expect(row("one").getAttribute("aria-pressed")).toBe("true");
  });

  it("chooses with a finger held on a row, and the press that ends it opens nothing", () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    show({ onSelect });
    fireEvent.touchStart(row("two"), { touches: [{ clientX: 5, clientY: 5 }] });
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.touchEnd(row("two"), { changedTouches: [{ clientX: 5, clientY: 5 }] });
    fireEvent.click(row("two"));
    expect(chosen()).toBe("two");
    expect(onSelect).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("opens the same menu by a right-press and by the dots", () => {
    for (const press of [() => fireEvent.contextMenu(row("one"), { clientX: 10, clientY: 10 }), () => fireEvent.click(screen.getByTestId("note-menu-one"))]) {
      const view = show();
      press();
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Open", "Pin", "Choose", "Delete"]);
      view.unmount();
    }
  });

  it("says how many there are, and an empty notebook offers its first page", () => {
    const view = show();
    expect(screen.getByTestId("note-total").textContent).toBe("3 notes");
    view.unmount();
    const onWrite = vi.fn();
    show({ notes: [], onWrite });
    expect(screen.queryByTestId("note-total")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Write the first page" }));
    expect(onWrite).toHaveBeenCalledOnce();
  });

  it("goes down the list by the keys tasks have: j, Shift X, the menu and Delete", () => {
    vi.useFakeTimers();
    const onDelete = vi.fn();
    show({ onDelete });
    const press = (key) => act(() => { expect(rowKey(key)).toBe(true); });
    press("j");
    expect(document.activeElement).toBe(row("one"));
    press("j");
    expect(document.activeElement).toBe(row("two"));
    press("ArrowUp");
    expect(document.activeElement).toBe(row("one"));
    press(".");
    expect(screen.getAllByRole("menuitem")[0].textContent).toBe("Open");
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    act(() => { vi.runAllTimers(); });
    act(() => { row("two").focus(); });
    press("j");
    press("Delete");
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "three" }));
    press("X");
    expect(chosen()).toBe("three");
    vi.useRealTimers();
  });

  it("takes no keys while it is put away", () => {
    show({ shown: false });
    expect(rowKey("j")).toBe(false);
  });

  it("stands under headings that fold, and a search looks inside them", () => {
    const sections = [{ key: "Pinned", label: "Pinned", notes: [some[0]] }, { key: "Today", label: "Today", notes: some.slice(1) }];
    const onFold = vi.fn();
    const view = show({ sections, folded: new Set(["Today"]), onFold });
    expect(screen.queryByTestId("note-row-two")).toBeNull();
    const heading = screen.getByRole("button", { name: /Today/ });
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(heading);
    expect(onFold).toHaveBeenCalledWith("Today");
    view.unmount();
    show({ sections, folded: new Set(["Today"]), search: "two" });
    expect(screen.getByTestId("note-row-two")).toBeTruthy();
  });

  it("names a note without a title by its first words, and a tag shown is pressed away", () => {
    const onShowAll = vi.fn();
    show({ notes: [note("x", { title: "", content_text: "Call the hut" })], show: "tag:trip", onShowAll });
    expect(row("x").textContent).toContain("Call the hut");
    fireEvent.click(screen.getByRole("button", { name: "Only notes tagged trip. Show all notes" }));
    expect(onShowAll).toHaveBeenCalled();
  });
});
