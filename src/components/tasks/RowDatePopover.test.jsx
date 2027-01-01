import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import RowDatePopover from "./RowDatePopover";

const open = (onChange = vi.fn()) => {
  render(<RowDatePopover value="" onChange={onChange}><button type="button">date</button></RowDatePopover>);
  fireEvent.click(screen.getByRole("button", { name: "date" }));
  return onChange;
};
const type = (words) => [...words].forEach((key) => fireEvent.keyDown(screen.getByRole("dialog"), { key }));

describe("the calendar on a row", () => {
  // A Friday.
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2027, 0, 1, 9)); });
  afterEach(() => vi.useRealTimers());

  it("takes a typed day with Enter", () => {
    const onChange = open();
    type("jan 5");
    expect(screen.getByRole("dialog").textContent).toContain("Tue, Jan 5, 2027. Enter takes it.");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("2027-01-05");
  });

  it("opens short where there is no room below, and brings the month on asking", () => {
    window.innerHeight = 500;
    open();
    expect(screen.queryByRole("grid")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Another day" }));
    expect(screen.getByRole("grid")).toBeTruthy();
  });

  it("shows the month at once where there is room", () => {
    window.innerHeight = 900;
    open();
    expect(screen.getByRole("grid")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Another day" })).toBeNull();
  });
});
