import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ShortcutsHelp from "@/components/ShortcutsHelp";
import { writePref } from "@/lib/device-prefs";

const show = (onOpenChange = () => {}, at = "/Active") => render(
  <MemoryRouter initialEntries={[at]}><ShortcutsHelp open onOpenChange={onOpenChange} /></MemoryRouter>,
);
/** The page behind the box, with a row of tasks on it. */
const withRows = () => { document.body.innerHTML = '<main id="page"><div data-row-id="1"></div></main>'; };

afterEach(() => { cleanup(); writePref("singleKeys", "on"); document.body.innerHTML = ""; });

describe("the list of keys", () => {
  it("has the keys for a marked row, can be searched, and has an x", () => {
    const change = vi.fn();
    withRows();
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
    withRows();
    show();
    expect(screen.queryByText("Change its date")).toBeNull();
    expect(screen.queryByText("Choose it")).toBeNull();
    expect(screen.getByText("Delete it")).toBeTruthy();
    expect(screen.getByText("Add a block, in a note")).toBeTruthy();
  });

  it("lists only what works on the page behind it", () => {
    show(undefined, "/Active");
    expect(screen.queryByText("Down the list, and up")).toBeNull();
    cleanup();
    show(undefined, "/Notes");
    expect(screen.queryByText("Tick the marked task")).toBeNull();
    expect(screen.getByText("New note")).toBeTruthy();
  });

  it("writes the keys in words away from a Mac", () => {
    withRows();
    show();
    expect(screen.getAllByText("Ctrl Shift Z", { selector: "kbd" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Shift X")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/[⇧↵⌘]/);
  });

  it("closes and presses the key when a line is pressed", async () => {
    const change = vi.fn();
    const heard = vi.fn();
    window.addEventListener("keydown", heard);
    show(change);
    // The box is gone by then, as the page that opens it would have it.
    change.mockImplementation(() => cleanup());
    fireEvent.click(screen.getByRole("button", { name: /Undo what you just did/ }));
    expect(change).toHaveBeenCalledWith(false);
    await waitFor(() => expect(heard).toHaveBeenCalled());
    expect(heard.mock.calls[0][0].key).toBe("z");
    window.removeEventListener("keydown", heard);
  });
});
