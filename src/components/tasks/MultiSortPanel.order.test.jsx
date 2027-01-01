import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import MultiSortPanel from "./MultiSortPanel";

function Harness() {
  const [sorts, setSorts] = useState(["priority_desc", "date_asc"]);
  return <MultiSortPanel sorts={sorts} onSortsChange={setSorts} page="active" />;
}

it("reads the order as a sentence, and offers the usual one only when it isn't it", () => {
  render(<Harness />);
  fireEvent.keyDown(screen.getByRole("button", { name: /^Sorted by/ }), { key: "Enter" });
  expect(screen.getByRole("menu").textContent).toContain("First by priority, lowest first");
  expect(screen.getByRole("menu").textContent).toContain("then by date, soonest first");
  fireEvent.click(screen.getByRole("button", { name: "Usual order" }));
  expect(screen.getByRole("menu").textContent).toContain("First by date, soonest first");
  expect(screen.queryByRole("button", { name: "Usual order" })).toBeNull();
});
