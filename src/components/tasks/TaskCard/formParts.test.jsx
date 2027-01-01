// @ts-nocheck
import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import SubtasksField from "@/components/tasks/TaskForm/SubtasksField";
import MakeOwnTask from "./MakeOwnTask";
import { feelDone } from "@/lib/done-feel";

const makeOwn = vi.fn();
vi.mock("@/hooks/useTaskActions", () => ({ useTaskActions: () => ({ makeOwn }) }));

describe("the parts of a task, in the forms", () => {
  it("makes a pasted list one part a line, with one Undo", () => {
    function Form() {
      const [form, setForm] = useState({ subtask_titles: ["Keys"] });
      return <SubtasksField form={form} setForm={setForm} task={null} existingSubtasks={[]} />;
    }
    render(<Form />);
    fireEvent.paste(screen.getByRole("textbox", { name: "New subtask" }), { clipboardData: { getData: () => "Boxes\n- Tape" } });
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Keys", "Boxes", "Tape"]);
    expect(screen.getByRole("status").textContent).toBe("Added 2 subtasks. Undo");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Keys"]);
  });

  it("saves the part's form before making it its own task", async () => {
    const order = [];
    makeOwn.mockImplementation(() => order.push("own"));
    render(<MakeOwnTask task={{ id: "a" }} before={async () => { order.push("saved"); }} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Make it its own task" })); });
    expect(order).toEqual(["saved", "own"]);
  });
});

describe("a tick", () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  it("buzzes on a touch screen, unless less motion is asked for", () => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    vi.stubGlobal("matchMedia", (query) => ({ matches: query === "(pointer: coarse)" }));
    feelDone();
    expect(vibrate).toHaveBeenCalledTimes(1);
    localStorage.setItem("pref:motion", "less");
    feelDone();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});
