// @ts-nocheck
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Calendar from "./index.jsx";
import { showDeleteToast } from "@/components/tasks/DeleteToast";

const mocks = vi.hoisted(() => ({ tasks: [], integrations: [], after: [], sync: vi.fn(), update: vi.fn() }));
vi.mock("@/api/apiClient", () => ({
  apiClient: { entities: { Task: { list: async () => mocks.tasks }, Priority: { list: async () => [] } } },
}));
vi.mock("@/hooks/useOfflineMutation", () => ({ useOfflineMutation: () => ({ updateTask: mocks.update }) }));
vi.mock("@/hooks/useIntegrations", () => ({
  useIntegrations: () => ({ integrations: mocks.integrations, sync: mocks.sync, syncing: false, refetch: async () => ({ data: mocks.after }) }),
  useIntegrationsConnected: () => mocks.integrations.length > 0,
}));
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: vi.fn() }));
vi.mock("@/components/tasks/TaskForm", () => ({ default: ({ open, task, defaultDueDate }) => (open ? <div data-testid="form">{task?.title || defaultDueDate}</div> : null) }));
vi.mock("@/components/company/Company", () => ({ default: () => null }));
vi.mock("@/lib/ThemeProvider", () => ({ useTheme: () => ({ isDark: false }) }));

let where;
let go;
function Probe() {
  where = useLocation();
  go = useNavigate();
  return null;
}
function visit(path) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Calendar />
        <Probe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const task = (over) => ({ id: "t", title: "Standup", status: "todo", task_type: "one_time", due_date: "2026-12-18", tags: [], ...over });
const range = () => screen.getByTestId("calendar-range").textContent;
const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T10:00:00"));
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  localStorage.clear();
  Object.assign(mocks, { tasks: [], integrations: [], after: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("the calendar's address", () => {
  it("opens the view and day it names, and the older `date`", () => {
    visit("/Calendar?view=day&day=2026-12-17");
    expect(range()).toBe("Thursday, December 17");
    cleanup();
    visit("/Calendar?date=2027-01-05&view=day");
    expect(range()).toBe("Tuesday, January 5, 2027");
  });

  it("makes going into a day a step back from, and stepping with arrows not one", async () => {
    visit("/Calendar");
    press("Next");
    expect(where.search).toBe("?view=month&day=2027-01-16");
    press("Open Monday, January 4");
    expect(where.search).toBe("?view=day&day=2027-01-04");
    press("Next");
    React.act(() => go(-1));
    await waitFor(() => expect(range()).toBe("January 2027"));
  });

  it("goes further through the month's name", () => {
    visit("/Calendar?view=month");
    press(/December 2026/);
    press("Next year");
    press("March 2027");
    expect(range()).toBe("March 2027");
  });

  it("starts the week where Settings says", () => {
    localStorage.setItem("pref:weekStart", "1");
    visit("/Calendar?view=week&day=2026-12-16");
    expect(range()).toBe("Dec 14 – Dec 20, 2026");
  });

  it("says a linked task is gone, with the way to Recently deleted", async () => {
    visit("/Calendar?task=nope");
    await waitFor(() => expect(showDeleteToast).toHaveBeenCalled());
    const [toast] = vi.mocked(showDeleteToast).mock.calls[0];
    expect(toast.label).toBe("That task isn’t here any more");
    expect(toast.action.label).toBe("Recently deleted");
    expect(where.search).toBe("");
  });

  it("opens a linked task once, then forgets the link", async () => {
    mocks.tasks = [task()];
    visit("/Calendar?task=t");
    await waitFor(() => expect(screen.getByTestId("form").textContent).toBe("Standup"));
    expect(where.search).toBe("");
  });
});

describe("on the calendar", () => {
  it("moves a focused chip a day with Alt and an arrow, with Undo, and says a repeat follows", async () => {
    mocks.tasks = [task({ task_type: "recurring", recurrence: "weekly" })];
    visit("/Calendar?view=month");
    fireEvent.keyDown(await screen.findByTitle("Standup"), { key: "ArrowRight", altKey: true });
    expect(mocks.update).toHaveBeenCalledWith("t", { due_date: "2026-12-19" });
    const [toast] = vi.mocked(showDeleteToast).mock.calls[0];
    expect(toast.label).toBe("Moved “Standup” to Sat, Dec 19. It now repeats from that day");
    toast.onUndo();
    expect(mocks.update).toHaveBeenLastCalledWith("t", { due_date: "2026-12-18" });
  });

  it("says why a holiday won't move", async () => {
    mocks.tasks = [task({ title: "Christmas", source_provider: "google", source_writable: false, source_kind: "event", source_calendar_id: "h", source_calendar_name: "Holidays" })];
    visit("/Calendar?view=month");
    const chip = await screen.findByTitle("Christmas");
    fireEvent.pointerDown(chip, { clientX: 0, clientY: 0 });
    fireEvent(chip, new MouseEvent("pointermove", { bubbles: true, clientX: 30, clientY: 0 }));
    expect(showDeleteToast).toHaveBeenCalledWith(expect.objectContaining({
      label: "Move it in Google Calendar (Holidays)",
      hideUndo: true,
      action: expect.objectContaining({ label: "Open it there" }),
    }));
    fireEvent.click(chip);
    expect(screen.queryByTestId("form")).toBeNull();
  });

  it("hides all but your own tasks, says so, and puts them back", async () => {
    mocks.tasks = [task(), task({ id: "w", title: "Review", source_calendar_id: "w", source_provider: "google", source_calendar_name: "Work" })];
    visit("/Calendar?view=month");
    await screen.findByTitle("Review");
    press("Shown on the calendar");
    fireEvent.click(await screen.findByRole("checkbox", { name: "Only my tasks" }));
    expect(screen.queryByTitle("Review")).toBeNull();
    expect(screen.getByText("1 task, 1 calendar hidden")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Only my tasks" }));
    expect(screen.getByTitle("Review")).toBeTruthy();
  });

  it("hides a tag's days and finished things, and keeps them hidden", async () => {
    mocks.tasks = [task({ tags: ["work"] }), task({ id: "h", title: "Paint", tags: ["work", "home"] }), task({ id: "d", title: "Filed", status: "done" })];
    visit("/Calendar?view=month");
    await screen.findByTitle("Standup");
    press("Shown on the calendar");
    fireEvent.click(await screen.findByRole("checkbox", { name: "Show tag work" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Finished tasks" }));
    // One with another tag still shown stays.
    expect(screen.queryByTitle("Standup")).toBeNull();
    expect(screen.queryByTitle("Filed")).toBeNull();
    expect(screen.getByTitle("Paint")).toBeTruthy();
    cleanup();
    visit("/Calendar?view=month");
    await screen.findByTitle("Paint");
    expect(screen.queryByTitle("Standup")).toBeNull();
    expect(screen.getByText("1 task, 1 tag hidden, finished hidden")).toBeTruthy();
  });

  it("leads to connecting a calendar from what is shown", async () => {
    visit("/Calendar?view=month");
    press("Shown on the calendar");
    expect((await screen.findByRole("link", { name: "Connect a calendar" })).getAttribute("href")).toContain("calendars");
  });

  it("puts a week number at each week once asked to", async () => {
    visit("/Calendar?view=month");
    expect(screen.queryByTestId("calendar-week-number")).toBeNull();
    press("Shown on the calendar");
    fireEvent.click(await screen.findByRole("checkbox", { name: "Week numbers" }));
    expect(screen.getAllByTestId("calendar-week-number")[0].textContent).toBe("Week 49");
  });

  it("is one stop of Tab to a month in the year, moved through with the arrows", () => {
    visit("/Calendar?view=year");
    const first = screen.getByRole("button", { name: /^Thursday, January 1($|,)/ });
    expect(first.tabIndex).toBe(0);
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement.getAttribute("aria-label")).toMatch(/^Thursday, January 8/);
    fireEvent.keyDown(document.activeElement, { key: "ArrowLeft" });
    expect(document.activeElement.getAttribute("aria-label")).toMatch(/^Wednesday, January 7/);
    expect(where.search).toBe("?view=year");
  });

  it("calls a day free only when the answer is in and nothing is on it", async () => {
    mocks.tasks = [task()];
    visit("/Calendar?view=day&day=2026-12-17");
    expect(screen.queryByText("A free day")).toBeNull();
    await screen.findByText("A free day");
    cleanup();
    visit("/Calendar?view=day&day=2026-12-18");
    await screen.findByText("Standup");
    expect(screen.queryByText("A free day")).toBeNull();
  });

  it("says once that the time zone changed", () => {
    localStorage.setItem("calendar_timezone", "Pacific/Auckland");
    visit("/Calendar");
    expect(screen.getByText(/^Now in/).textContent).toMatch(/^Now in .+ time\. Tasks keep their hours\.$/);
    cleanup();
    visit("/Calendar");
    expect(screen.queryByText(/^Now in/)).toBeNull();
  });

  it("names a calendar that needs reconnecting, with the way to fix it", () => {
    mocks.integrations = [{ id: "g", provider: "google", status: "needs_reauth" }];
    visit("/Calendar");
    expect(screen.getByTestId("calendar-reconnect").textContent).toBe("Google Calendar needs reconnecting. Reconnect");
  });

  it("says how a sync by hand went", async () => {
    mocks.integrations = [{ id: "g", provider: "google", status: "active" }];
    mocks.after = mocks.integrations;
    visit("/Calendar");
    press(/Sync/);
    await waitFor(() => expect(showDeleteToast).toHaveBeenCalledWith(expect.objectContaining({ label: "Your calendars are up to date" })));
    mocks.after = [{ id: "g", provider: "google", status: "active", last_error: "Google (500)" }];
    press(/Sync/);
    await waitFor(() => expect(showDeleteToast).toHaveBeenLastCalledWith(expect.objectContaining({ label: expect.stringContaining("had a problem of its own") })));
  });
});
