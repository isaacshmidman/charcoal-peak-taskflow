// @ts-nocheck
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { endPitch, rest, startPitch } from "@/lib/climb/pitch";
import OnTheClock from "./OnTheClock";

const createTask = vi.fn(() => Promise.resolve({ id: "new" }));
const deleteTask = vi.fn(() => Promise.resolve());
vi.mock("@/hooks/useOfflineMutation", () => ({ useOfflineMutation: () => ({ createTask, deleteTask }) }));
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: vi.fn() }));

const page = () => render(
  <MemoryRouter initialEntries={["/Mountain?climb=a"]}>
    <div data-testid="on-the-wall"><div className="world-part-body"><p aria-live="polite" /></div></div>
    <OnTheClock />
  </MemoryRouter>,
);

beforeEach(() => { vi.clearAllMocks(); startPitch({ id: "a", title: "Report" }, 25); });
afterEach(() => act(() => endPitch()));

describe("on the clock", () => {
  it("n opens one line, Enter saves it with no date, and Undo takes it back", async () => {
    page();
    const heard = vi.fn();
    window.addEventListener("keydown", heard);
    fireEvent.keyDown(document.body, { key: "n" });
    // The app's own n (a new task) must see that this one is taken.
    expect(heard.mock.calls[0][0].defaultPrevented).toBe(true);
    window.removeEventListener("keydown", heard);

    const line = screen.getByRole("textbox", { name: "Put it down for later" });
    expect(document.activeElement).toBe(line);
    fireEvent.change(line, { target: { value: "  Ring the plumber " } });
    fireEvent.submit(line.closest("form"));
    expect(createTask).toHaveBeenCalledWith({ title: "Ring the plumber", status: "todo", task_type: "one_time", due_date: "" });
    expect(screen.queryByRole("textbox")).toBeNull();

    const said = showDeleteToast.mock.calls[0][0];
    expect(said.label).toBe("“Ring the plumber” put down for later");
    await said.onUndo();
    expect(deleteTask).toHaveBeenCalledWith("new", { skipDeletedRecord: true });
  });

  it("can be opened without a keyboard, and Escape puts it away unsaved", () => {
    page();
    fireEvent.click(screen.getByRole("button", { name: "Put it down for later" }));
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("says since when a paused clock has been paused", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 16, 14, 15) });
    act(() => rest());
    page();
    expect(screen.getByTestId("paused-since").textContent).toBe("Paused since 2:15 PM.");
    vi.useRealTimers();
  });
});
