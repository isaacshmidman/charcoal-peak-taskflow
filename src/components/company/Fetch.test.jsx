// @ts-nocheck
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { countFetch } from "@/lib/climb/fetch";
import { toDateStr } from "@/lib/dates";
import Fetch from "./Fetch";

const todayStart = new Date(2026, 11, 16);
const task = (id, title, extra = {}) => ({ id, title, status: "todo", due_date: "2026-12-16", task_time: "", tags: [], ...extra });
vi.mock("framer-motion", async (original) => original());
let climb;
vi.mock("@/components/climb/ClimbContext", () => ({ useClimb: () => climb }));
vi.mock("@/hooks/useTaskActions", () => ({ useTaskActions: () => ({ toggleDone: vi.fn(), moveDate: vi.fn() }) }));
vi.mock("@/components/tasks/useTaskDialogs", () => ({ useTaskDialogs: () => ({ edit: vi.fn(), dialogs: null }) }));

const ask = () => render(<MemoryRouter><Fetch asked={1} onDone={() => {}} /></MemoryRouter>);
const day = toDateStr(todayStart);

beforeEach(() => {
  localStorage.clear();
  climb = { tasks: [task("a", "Call the bank")], priorities: [], hidden: new Set(), todayStart };
});

describe("the dog", () => {
  it("runs the first two times of a day, and from the third is already there", async () => {
    // Nothing is drawn here, so a run never ends.
    const first = ask();
    expect(screen.getByText("the dog is looking…", { exact: false })).toBeTruthy();
    first.unmount();
    countFetch(day);
    countFetch(day);
    await act(async () => { ask(); });
    expect(screen.getByTestId("fetch-title").textContent).toBe("Call the bank");
  });

  it("has two buttons, and two quiet words under them", async () => {
    countFetch(day); countFetch(day);
    await act(async () => { ask(); });
    const names = screen.getAllByRole("button").map((button) => button.textContent).filter(Boolean);
    expect(names).toEqual(["Call the bank", "Do it now", "Another", "Something small", "Not today"]);
    fireEvent.click(screen.getByRole("button", { name: "Another" }));
    expect(screen.getByText("That's everything there is.")).toBeTruthy();
  });

  it("says when all that is left waits on somebody", async () => {
    climb.tasks = [task("a", "Hear from the council", { tags: ["Waiting"] })];
    countFetch(day); countFetch(day);
    await act(async () => { ask(); });
    expect(screen.queryByText("Hear from the council")).toBeNull();
    expect(screen.getByText("What's left is waiting on somebody, so it stays put.")).toBeTruthy();
  });
});
