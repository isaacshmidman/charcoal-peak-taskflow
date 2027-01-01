// @ts-nocheck
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Calendar from "./index.jsx";
import { useEdgeTurn } from "./useEdgeTurn";
import { Calendar as PopMonth } from "@/components/ui/calendar";
import { meetingLink } from "@/lib/calendar-meeting";
import { shownDays, stepShownDays } from "@/lib/week";
import { toDateStr } from "@/lib/dates";

const mocks = vi.hoisted(() => ({ tasks: [], update: vi.fn() }));
vi.mock("@/api/apiClient", () => ({
  apiClient: { entities: { Task: { list: async () => mocks.tasks }, Priority: { list: async () => [] }, SavedTag: { list: async () => [] } } },
}));
vi.mock("@/hooks/useOfflineMutation", () => ({ useOfflineMutation: () => ({ updateTask: mocks.update }) }));
vi.mock("@/hooks/useIntegrations", () => ({
  useIntegrations: () => ({ integrations: [], sync: vi.fn(), syncing: false, refetch: async () => ({ data: [] }) }),
  useIntegrationsConnected: () => false,
}));
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: vi.fn() }));
vi.mock("@/components/tasks/TaskForm", () => ({ default: ({ open, task }) => (open ? <div data-testid="form">{task?.title || "new"}</div> : null) }));
vi.mock("@/components/company/Company", () => ({ default: () => null }));
vi.mock("@/lib/ThemeProvider", () => ({ useTheme: () => ({ isDark: false }) }));

let where;
function Probe() {
  where = useLocation();
  return null;
}
const visit = (path, client = new QueryClient()) => render(
  <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[path]}>
      <Calendar />
      <Probe />
    </MemoryRouter>
  </QueryClientProvider>,
);
const task = (over) => ({ id: "t", title: "Standup", status: "todo", task_type: "one_time", due_date: "2026-12-18", tags: [], ...over });
/** A press as a mouse or a finger makes it. */
const pressWith = (el, pointerType, detail = 1) => {
  const down = new MouseEvent("pointerdown", { bubbles: true });
  Object.defineProperty(down, "pointerType", { value: pointerType });
  fireEvent(el, down);
  fireEvent.click(el, { detail });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T10:00:00"));
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  localStorage.clear();
  mocks.tasks = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("a press on a calendar item", () => {
  it("shows the small card for a mouse, with Join, and Open leads to the form", async () => {
    mocks.tasks = [task({ task_time: "2:00PM", task_end_time: "3:00PM", description: 'Call: <a href="https://meet.google.com/abc-defg-hij">here</a>.' })];
    visit("/Calendar?view=month");
    pressWith(await screen.findByTitle("Standup"), "mouse");
    const card = await screen.findByTestId("calendar-card");
    expect(screen.queryByTestId("form")).toBeNull();
    expect(card.textContent).toContain("Fri, Dec 18, ");
    expect(within(card).getByRole("link", { name: "Join" }).getAttribute("href")).toBe("https://meet.google.com/abc-defg-hij");
    fireEvent.click(within(card).getByRole("button", { name: "Open" }));
    expect(screen.getByTestId("form").textContent).toBe("Standup");
    expect(screen.queryByTestId("calendar-card")).toBeNull();
  });

  it("opens the form at once for a finger, the keyboard, and a double press", async () => {
    mocks.tasks = [task()];
    visit("/Calendar?view=month");
    pressWith(await screen.findByTitle("Standup"), "touch");
    expect(screen.getByTestId("form")).toBeTruthy();
    expect(screen.queryByTestId("calendar-card")).toBeNull();
    cleanup();
    visit("/Calendar?view=month");
    fireEvent.keyDown(await screen.findByTitle("Standup"), { key: "Enter" });
    expect(screen.getByTestId("form")).toBeTruthy();
    cleanup();
    visit("/Calendar?view=month");
    const chip = await screen.findByTitle("Standup");
    pressWith(chip, "mouse");
    fireEvent.doubleClick(chip);
    expect(screen.getByTestId("form")).toBeTruthy();
    expect(screen.queryByTestId("calendar-card")).toBeNull();
  });

  it("offers no Done for an event, and no Delete for one that can't be changed", async () => {
    mocks.tasks = [task({ source_kind: "event", source_provider: "google", source_writable: false, source_calendar_id: "h", source_calendar_name: "Holidays" })];
    visit("/Calendar?view=month");
    pressWith(await screen.findByTitle("Standup"), "mouse");
    const card = await screen.findByTestId("calendar-card");
    expect(within(card).queryByRole("button", { name: "Done" })).toBeNull();
    expect(within(card).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(card.textContent).toContain("Holidays");
  });

  it("right-press has the row's menu", async () => {
    mocks.tasks = [task()];
    visit("/Calendar?view=month");
    fireEvent.contextMenu(await screen.findByTitle("Standup"), { clientX: 5, clientY: 5 });
    expect(await screen.findByRole("menuitem", { name: "Done" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /^Tomorrow/ })).toBeTruthy();
  });
});

describe("what is shown", () => {
  const work = task({ id: "w", title: "Review", source_calendar_id: "w", source_provider: "google", source_calendar_name: "Work" });

  it("says what the count is of, names what is hidden, and Show brings it back", async () => {
    mocks.tasks = [task(), work];
    visit("/Calendar?view=month");
    await screen.findByTitle("Review");
    expect(screen.getByText("2 tasks in December")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Shown on the calendar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Only Zephyrly" }));
    expect(screen.queryByTitle("Review")).toBeNull();
    expect(screen.getByText("1 task in December, Work is hidden")).toBeTruthy();
    // Pressed again: all of them.
    fireEvent.click(screen.getByRole("button", { name: "Only Zephyrly" }));
    expect(screen.getByTitle("Review")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Only Work" }));
    fireEvent.click(screen.getByText("Show", { selector: "button" }));
    expect(screen.getByTitle("Standup")).toBeTruthy();
  });

  it("Only a tag puts the untagged away too, and says so", async () => {
    mocks.tasks = [task({ tags: ["work"] }), task({ id: "p", title: "Plain" })];
    visit("/Calendar?view=month");
    await screen.findByTitle("Plain");
    fireEvent.click(screen.getByRole("button", { name: "Shown on the calendar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Only work" }));
    expect(screen.queryByTitle("Plain")).toBeNull();
    expect(screen.getByText("1 task in December, Everything with no tag is hidden")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Only work" }));
    expect(screen.getByTitle("Plain")).toBeTruthy();
  });

  it("puts the weekends away from Week, and chooses the hours' height by name", async () => {
    visit("/Calendar?view=week&day=2026-12-16");
    expect(screen.getByTestId("calendar-timed-2026-12-19")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Shown on the calendar" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Weekends" }));
    expect(screen.queryByTestId("calendar-timed-2026-12-19")).toBeNull();
    expect(screen.getByTestId("calendar-range").textContent).toBe("Dec 14 – Dec 18, 2026");
    fireEvent.click(screen.getByRole("button", { name: "Tall" }));
    expect(localStorage.getItem("pref:hourSize")).toBe("tall");
  });
});

describe("searching the calendar", () => {
  it("counts the matches and steps through them, whatever the month", async () => {
    mocks.tasks = [task({ id: "a", title: "Gym a", due_date: "2026-10-02" }), task({ id: "b", title: "Gym b" }), task({ id: "c", title: "Gym c", due_date: "2027-03-05" })];
    visit("/Calendar?view=month");
    await screen.findByTitle("Gym b");
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "gym" } });
    const line = await screen.findByTestId("calendar-matches");
    expect(line.textContent).toContain("2 of 3");
    await waitFor(() => expect(screen.getByTitle("Gym b").hasAttribute("data-found")).toBe(true), { timeout: 2000 });
    fireEvent.click(screen.getByRole("button", { name: "Later match" }));
    expect(where.search).toBe("?view=month&day=2027-03-05");
    expect(line.textContent).toContain("3 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Later match" }));
    expect(line.textContent).toContain("1 of 3");
    expect(where.search).toBe("?view=month&day=2026-10-02");
  });
});

describe("today's day", () => {
  it("has the late ones folded under Any time, and a line that adds to the day", async () => {
    window.matchMedia = (query) => ({ matches: query.includes("min-width"), media: query, addEventListener() {}, removeEventListener() {} });
    mocks.tasks = [task({ title: "Old one", due_date: "2026-12-10" })];
    visit("/Calendar?view=day");
    const fold = await screen.findByRole("button", { name: /Still with you/ });
    expect(screen.queryByTitle("Old one")).toBeNull();
    fireEvent.click(fold);
    expect(screen.getByTitle("Old one")).toBeTruthy();
    expect(screen.getByTestId("quick-line-open")).toBeTruthy();
  });
});

describe("a card held at the edge", () => {
  it("turns once, then waits twice as long before each next turn", () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    const onTurn = vi.fn();
    const area = () => ({ getBoundingClientRect: () => ({ left: 0, right: 1000, top: 0, bottom: 500 }) });
    renderHook(() => useEdgeTurn({ active: true, area, onTurn }));
    act(() => { window.dispatchEvent(new MouseEvent("pointermove", { clientX: 995, clientY: 100 })); });
    const after = (ms) => { act(() => { vi.advanceTimersByTime(ms); }); return onTurn.mock.calls.length; };
    expect(after(500)).toBe(1);
    expect(after(999)).toBe(1);
    expect(after(1)).toBe(2);
    expect(after(1999)).toBe(2);
    expect(after(1)).toBe(3);
  });
});

describe("the small helpers", () => {
  it("skips the weekend when it is put away", () => {
    const friday = new Date(2026, 11, 18);
    expect(shownDays(friday, 3, false).map(toDateStr)).toEqual(["2026-12-18", "2026-12-21", "2026-12-22"]);
    expect(toDateStr(stepShownDays(friday, 1, false))).toBe("2026-12-21");
    expect(toDateStr(stepShownDays(new Date(2026, 11, 21), -1, false))).toBe("2026-12-18");
  });

  it("finds only a real meeting room", () => {
    expect(meetingLink({ description: "Join https://acme.zoom.us/j/123?pwd=a&amp;x=1, thanks" })).toBe("https://acme.zoom.us/j/123?pwd=a&x=1");
    expect(meetingLink({ description: "https://zoom.us https://evil-zoom.us/j/1 https://example.com/meet.google.com/x" })).toBe("");
  });
});

describe("the pop-up month", () => {
  it("dots the days with open tasks, says how many, and offers the twelve months", async () => {
    const client = new QueryClient();
    client.setQueryData(["tasks"], [task(), task({ id: "2" }), task({ id: "d", due_date: "2026-12-19", status: "done" })]);
    const { container } = render(
      <QueryClientProvider client={client}><PopMonth mode="single" selected={new Date(2026, 11, 16)} defaultMonth={new Date(2026, 11, 1)} /></QueryClientProvider>,
    );
    expect(screen.getByRole("gridcell", { name: "18 , 2 open tasks" })).toBeTruthy();
    expect(container.querySelectorAll('[data-testid="day-dot"]')).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "December 2026" }));
    fireEvent.click(screen.getByRole("button", { name: "Next year" }));
    fireEvent.click(screen.getByRole("button", { name: "March 2027" }));
    expect(screen.getByRole("button", { name: "March 2027" })).toBeTruthy();
    expect(screen.queryByTestId("calendar-months")).toBeNull();
  });
});
