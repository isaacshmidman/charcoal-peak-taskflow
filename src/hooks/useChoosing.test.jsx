import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useChoosing } from "./useChoosing";

const TASKS = ["a", "b", "c", "d"].map((id) => ({ id }));

function List({ tasks = TASKS }) {
  const picked = useChoosing(tasks);
  return (
    <>
      <output>{picked.active ? picked.chosen.map((task) => task.id).join("") || "none" : "off"}</output>
      <button type="button" onClick={picked.start}>start</button>
      {tasks.map((task) => {
        const row = picked.rowProps(task);
        return <button key={task.id} type="button" onClick={(e) => row.onChoose(task, { range: e.shiftKey })}>{task.id}</button>;
      })}
      <input aria-label="words" />
    </>
  );
}

const setup = () => render(<MemoryRouter><List /></MemoryRouter>);
const said = () => screen.getByRole("status").textContent;
const press = (name, more) => fireEvent.click(screen.getByRole("button", { name }), more);

it("takes every row from the last one pressed to a Shift-pressed one, either way", () => {
  setup();
  press("c");
  press("a", { shiftKey: true });
  expect(said()).toBe("abc");
  press("d", { shiftKey: true });
  expect(said()).toBe("abcd");
});

it("starts with none, takes all by Ctrl A, and ends on Escape", () => {
  setup();
  fireEvent.keyDown(document.body, { key: "a", ctrlKey: true });
  expect(said()).toBe("off");
  press("start");
  expect(said()).toBe("none");
  // In a box of words, Ctrl A is the words'.
  fireEvent.keyDown(screen.getByRole("textbox", { name: "words" }), { key: "a", ctrlKey: true });
  expect(said()).toBe("none");
  fireEvent.keyDown(document.body, { key: "a", metaKey: true });
  expect(said()).toBe("abcd");
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(said()).toBe("off");
});

it("ends when the last one is let go", () => {
  setup();
  press("b");
  press("b");
  expect(said()).toBe("off");
});
