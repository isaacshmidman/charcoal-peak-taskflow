import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import ChooseBar from "./ChooseBar";

const opened = [];
vi.mock("@/lib/task-window", () => ({ openTask: (id) => opened.push(id) }));

const a = { id: "a", title: "Call", status: "todo", due_date: "2027-03-01", task_time: "9:00AM" };
const b = { id: "b", title: "Post", status: "todo", due_date: "", task_time: "10:00AM" };

function bar(chosen) {
  const actions = { many: { done: vi.fn(), date: vi.fn(), later: vi.fn(), tag: vi.fn(), remove: vi.fn() }, copy: vi.fn(), moveDate: vi.fn(), updateTask: vi.fn() };
  const picked = { chosen, active: true, everything: false, clear: vi.fn(), all: vi.fn() };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><ChooseBar picked={picked} actions={actions} /></MemoryRouter>
    </QueryClientProvider>,
  );
  return { actions, picked };
}
const names = () => screen.getAllByRole("button").map((button) => button.getAttribute("aria-label") || button.textContent);
const openMore = () => fireEvent.keyDown(screen.getByRole("button", { name: "More" }), { key: "Enter" });
const lines = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

describe("the choosing bar", () => {
  it("has the same buttons for one as for several, so none moves", () => {
    bar([a]);
    const one = names();
    document.body.innerHTML = "";
    bar([a, b]);
    expect(names()).toEqual(one);
    expect(one).toEqual(["All", "Done", "Date", "Tag", "More", "Delete", "Stop choosing"]);
  });

  it("gives one task Open, Make a copy, Climb it and No date", () => {
    const { actions, picked } = bar([a]);
    openMore();
    expect(lines()).toEqual(["Open", "Make a copy", "Climb it", "No date"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Open" }));
    expect(opened).toEqual(["a"]);
    expect(picked.clear).toHaveBeenCalled();
    expect(actions.copy).not.toHaveBeenCalled();
  });

  it("gives several what fits them all", () => {
    const { actions } = bar([a, b]);
    openMore();
    expect(lines()).toEqual(["An hour later", "No date"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "No date" }));
    expect(actions.many.date).toHaveBeenCalledWith([a, b], "");
  });
});
