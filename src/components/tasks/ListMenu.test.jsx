import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ListMenu from "./ListMenu";

vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: () => {} }));

describe("the page's one menu", () => {
  it("holds the order, choosing and copying, and opens the order beside itself", async () => {
    const onChoose = vi.fn();
    render(<ListMenu tasks={[{ id: "a", title: "Call" }]} onChoose={onChoose} sorts={["priority_asc"]} usual={["date_asc"]} onSortsChange={() => {}} page="active" />);
    fireEvent.keyDown(screen.getByRole("button", { name: "List options" }), { key: "Enter" });
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Orderby priority", "Choose several", "Copy as text"]);
    await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: /^Order/ })); });
    expect((await screen.findByRole("dialog", { name: "Order of the list" })).textContent).toContain("First by priority, highest first");
  });
});
