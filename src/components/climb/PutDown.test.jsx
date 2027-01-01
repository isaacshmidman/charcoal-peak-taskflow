// @ts-nocheck
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { endPitch, startPitch, usePitch } from "@/lib/climb/pitch";
import { notePutDown, readPutDown, stillPutDown } from "@/lib/climb/put-down";
import { lightRow } from "@/lib/light-row";
import PutDown from "./PutDown";

vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: vi.fn() }));
vi.mock("@/lib/light-row", () => ({ lightRow: vi.fn() }));

const task = (id, title) => ({ id, title, status: "todo", due_date: "" });
const tasks = [task("p", "Ring the plumber"), task("m", "Buy milk")];

/** The panel is there once the climb is off, as after "It's done". */
function Page({ panel }) {
  const pitch = usePitch();
  return (
    <>
      <p data-testid="where">{useLocation().pathname}</p>
      {panel && !pitch && <div data-testid="climbed"><div className="world-part-body"><p role="status">Climbed.</p></div></div>}
      <PutDown tasks={tasks} />
    </>
  );
}
const page = (panel) => render(<MemoryRouter initialEntries={["/Mountain"]}><Page panel={panel} /></MemoryRouter>);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 16, 14, 0) });
  vi.clearAllMocks();
  localStorage.clear();
  startPitch({ id: "a", title: "Report" }, 25);
  const at = JSON.parse(localStorage.getItem("climbPitch")).startedAt;
  notePutDown(at, "Ring the plumber");
  notePutDown(at, "Buy milk");
});
afterEach(() => { act(() => endPitch()); vi.useRealTimers(); });

describe("what was put down during a climb", () => {
  it("is said on the panel when it was finished, and opens in the list", async () => {
    page(true);
    await act(async () => { endPitch(); });
    await act(async () => { vi.advanceTimersByTime(600); });
    expect(showDeleteToast).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "2 things put down for later" }));
    expect(lightRow).toHaveBeenCalledWith(["p", "m"]);
    expect(screen.getByTestId("where").textContent).toBe("/Active");
    expect(readPutDown()).toBeNull();
  });

  it("is the app's message when the climb was left, and said once", async () => {
    const first = page(false);
    await act(async () => { endPitch(); });
    await act(async () => { vi.advanceTimersByTime(600); });
    expect(showDeleteToast).toHaveBeenCalledTimes(1);
    expect(showDeleteToast.mock.calls[0][0].label).toBe("2 things put down for later");
    first.unmount();
    page(false);
    await act(async () => { vi.advanceTimersByTime(600); });
    expect(showDeleteToast).toHaveBeenCalledTimes(1);
  });

  it("leaves out what is finished or gone, and knows one by its words once it has another id", () => {
    const items = [{ key: 1, title: "Ring the plumber", id: "temp" }, { key: 2, title: "Buy milk", id: "m" }, { key: 3, title: "Gone" }];
    expect(stillPutDown(items, [tasks[0], { ...tasks[1], status: "done" }])).toEqual(["p"]);
  });
});
