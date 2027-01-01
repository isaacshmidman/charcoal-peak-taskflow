import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommandPalette from "@/components/CommandPalette";
import NavTip from "@/components/nav/NavTip";
import { onTaskRequest } from "@/lib/task-window";

const toggleDone = vi.fn();
const createTask = vi.fn(async () => ({ id: "made" }));
vi.mock("@/hooks/useTaskActions", () => ({ useTaskActions: () => ({ toggleDone, createTask }) }));
vi.mock("@/hooks/useKeepTags", () => ({ useKeepTags: () => () => {} }));
vi.mock("@/api/apiClient", () => {
  const list = async () => [];
  return { apiClient: { entities: new Proxy({}, { get: () => ({ list, filter: list }) }) } };
});

const tasks = [{ id: "1", title: "Send the invoice", status: "todo", tags: [] }, { id: "2", title: "Send the parcel", status: "todo", tags: [] }];

let address = "";
function Where() {
  const { pathname, search } = useLocation();
  address = `${pathname}${search}`;
  return null;
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["tasks"], tasks);
  client.setQueryData(["deletedTasks"], [{ id: "d1", title: "Send the old report" }]);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/Today"]}><CommandPalette open onOpenChange={() => {}} /><Where /></MemoryRouter>
    </QueryClientProvider>,
  );
}
const type = (value) => fireEvent.change(screen.getByRole("textbox", { name: "Search everything" }), { target: { value } });
const press = (key, more) => fireEvent.keyDown(screen.getByRole("textbox", { name: "Search everything" }), { key, ...more });
const lit = () => document.querySelector('[data-active="true"]')?.textContent;

beforeEach(() => { localStorage.clear(); toggleDone.mockClear(); createTask.mockClear(); });
afterEach(cleanup);

describe("search everything", () => {
  it("marks the lit task done with Mod+Enter", () => {
    show();
    type("invoice");
    press("Enter", { ctrlKey: true });
    expect(toggleDone).toHaveBeenCalledWith(tasks[0]);
  });

  it("puts what was chosen before for the same letters first", () => {
    show();
    type("send");
    expect(lit()).toContain("invoice");
    press("ArrowDown");
    press("Enter");
    cleanup();
    show();
    type("send");
    expect(lit()).toContain("parcel");
    expect(screen.getByText("Last time")).toBeTruthy();
  });

  it("offers a typed day in the calendar", () => {
    show();
    type("dec 25");
    expect(lit()).toMatch(/Open .*Dec 25.* in the calendar/);
    press("Enter");
    expect(address).toMatch(/^\/Calendar\?date=\d{4}-12-25&view=day$/);
  });

  it("adds a whole task with Enter, and says what it understood", async () => {
    show();
    type("call mum tomorrow 5pm #family");
    expect(lit()).toContain("New task “call mum”");
    expect(screen.getByTestId("palette-understood").textContent).toMatch(/^Tomorrow, 5.*#family$/);
    await act(async () => { press("Enter"); });
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ title: "call mum", task_time: "5:00PM", tags: ["family"] }));
  });

  it("opens the form instead with Shift+Enter", () => {
    const heard = vi.fn();
    const stop = onTaskRequest(heard);
    show();
    type("call mum tomorrow");
    press("Enter", { shiftKey: true });
    expect(createTask).not.toHaveBeenCalled();
    expect(heard).toHaveBeenCalledWith({ kind: "new", draft: expect.objectContaining({ title: "call mum", due_date: expect.any(String) }) });
    stop();
  });

  it("shows what is in Recently deleted at the very end", () => {
    show();
    type("send");
    const titles = [...document.querySelectorAll("p.text-\\[15px\\]")].map((p) => p.textContent);
    expect(titles.at(-1)).toBe("In Recently deleted");
    fireEvent.click(screen.getByRole("button", { name: /Send the old report/ }));
    expect(address).toBe("/RecentlyDeleted");
  });

  it("names the setting that matched", () => {
    show();
    type("dark");
    expect(lit()).toContain("Settings: Theme");
    expect(lit()).toContain("Appearance");
  });
});

describe("a name label in the navigation", () => {
  it("goes when its button is pressed, until the pointer has left", async () => {
    const { container } = render(<NavTip label="Tags"><button type="button">#</button></NavTip>);
    expect(screen.getByTestId("nav-tip")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(screen.queryByTestId("nav-tip")).toBeNull();
    fireEvent.pointerLeave(container.firstChild);
    expect(screen.getByTestId("nav-tip")).toBeTruthy();
  });
});
