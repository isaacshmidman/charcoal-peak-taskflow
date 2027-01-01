import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TaskCard from "./index.jsx";
import { rowKey } from "@/lib/row-keys";
import { toDateStr } from "@/lib/dates";

const priorities = [{ id: "h", name: "High", order: 3 }, { id: "m", name: "Medium", order: 2 }, { id: "l", name: "Low", order: 1 }];
const task = (id, extra = {}) => ({ id, title: id, status: "todo", due_date: toDateStr(new Date()), task_time: "", tags: [], ...extra });
const card = (t, props = {}) => <TaskCard key={t.id} task={t} priorities={priorities} onToggleDone={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onUpdate={vi.fn()} {...props} />;

describe("what a row leaves unsaid", () => {
  it("shows only the time where the day is said, or a calendar sign", () => {
    render(<>{card(task("a", { task_time: "11:59PM" }), { dayKnown: true })}{card(task("b"), { dayKnown: true })}</>);
    const [timed, empty] = document.querySelectorAll("[data-row-date]");
    expect(timed.textContent).toBe("11:59 PM");
    expect(timed.getAttribute("aria-label")).toBe("Change the date (Today, 11:59 PM)");
    expect(empty.textContent).toBe("");
    expect(empty.getAttribute("aria-label")).toBe("Change the date (Today)");
  });

  it("leaves out the tag of the page it is on", () => {
    render(card(task("a", { tags: ["Work", "errand"] }), { hideTag: "work" }));
    expect(screen.queryByText("Work")).toBeNull();
    expect(screen.getByText("errand")).toBeTruthy();
  });

  it("has a choosing box while choosing, and any press on it picks the row", () => {
    const onChoose = vi.fn();
    const onToggleDone = vi.fn();
    render(card(task("a", { status: "done" }), { onChoose, onToggleDone, choosing: true, chosen: false }));
    const box = screen.getByRole("checkbox", { name: "Choose a" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(box);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onToggleDone).not.toHaveBeenCalled();
  });
});

describe("a marked row's keys", () => {
  it("goes to the first and last with Home and End, and opens its menu with a full stop", async () => {
    render(<QueryClientProvider client={new QueryClient()}>{["one", "two", "three"].map((id) => card(task(id)))}</QueryClientProvider>);
    const marked = () => document.querySelector("[data-marked]")?.getAttribute("data-row-id");
    // Nothing marked: the page keeps these keys.
    expect(rowKey("End")).toBe(false);
    expect(rowKey(".")).toBe(false);
    screen.getByRole("button", { name: "Edit two" }).focus();
    rowKey("j");
    expect(rowKey("End")).toBe(true);
    expect(marked()).toBe("three");
    expect(rowKey("Home")).toBe(true);
    expect(marked()).toBe("one");
    expect(rowKey(".")).toBe(true);
    expect(await screen.findByRole("menu")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Copy as text" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Follow up in a week" })).toBeTruthy();
  });
});
