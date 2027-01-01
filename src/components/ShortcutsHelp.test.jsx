import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ShortcutsHelp from "@/components/ShortcutsHelp";
import { writePref } from "@/lib/device-prefs";

const show = (onOpenChange = () => {}) => render(
  <MemoryRouter initialEntries={["/Active"]}><ShortcutsHelp open onOpenChange={onOpenChange} /></MemoryRouter>,
);

afterEach(() => { cleanup(); writePref("singleKeys", "on"); });

describe("the list of keys", () => {
  it("has the keys for a marked row, can be searched, and has an x", () => {
    const change = vi.fn();
    show(change);
    for (const label of ["Change its date", "Delete it", "Choose all, while choosing", "Do it again after Undo"]) expect(screen.getByText(label)).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox", { name: "Find a shortcut" }), { target: { value: "bold" } });
    expect(screen.getByText("Bold, italic, underline")).toBeTruthy();
    expect(screen.queryByText("Delete it")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(change).toHaveBeenCalledWith(false);
  });

  it("leaves out single keys when they are off, not the ones typed in a note", () => {
    writePref("singleKeys", "off");
    show();
    expect(screen.queryByText("Change its date")).toBeNull();
    expect(screen.queryByText("Choose it")).toBeNull();
    expect(screen.getByText("Delete it")).toBeTruthy();
    expect(screen.getByText("Add a block, in a note")).toBeTruthy();
  });
});
