import { fireEvent, render, screen } from "@testing-library/react";
import { DndContext } from "@dnd-kit/core";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { CHOOSE_EVENT } from "@/lib/row-keys";
import { heldStill, Movable } from "./Movable";

const Card = /** @type {any} */ (Movable);
const task = { id: "a", title: "Buy milk", status: "todo", due_date: "2027-01-01", tags: [] };

function card({ choosing = false, chosen = false } = {}) {
  const onChoose = vi.fn();
  const onEdit = vi.fn();
  render(
    <MemoryRouter>
      <DndContext>
        <Card task={task} place="tod" priorities={[]} picked={{ rowProps: () => ({ onChoose, choosing, chosen }) }} onEdit={onEdit} onToggleDone={() => {}} onUpdate={() => {}} />
      </DndContext>
    </MemoryRouter>,
  );
  return { onChoose, onEdit };
}

describe("choosing on the board", () => {
  it("a Shift-press picks the card and doesn't open it", () => {
    const { onChoose, onEdit } = card();
    fireEvent.click(screen.getByRole("button", { name: "Buy milk" }), { shiftKey: true });
    expect(onChoose).toHaveBeenCalledWith(task, { range: true });
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("while choosing, any press picks, and the tick box is a choosing box", () => {
    const { onChoose } = card({ choosing: true, chosen: true });
    const box = screen.getByRole("checkbox", { name: "Choose Buy milk" });
    expect(box.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(box);
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it("takes Shift+X", () => {
    const { onChoose } = card();
    screen.getByTestId("compact-task-a").parentElement.dispatchEvent(new CustomEvent(CHOOSE_EVENT));
    expect(onChoose).toHaveBeenCalledWith(task);
  });

  it("knows a finger that held and let go from one that carried", () => {
    const touch = { type: "touchstart" };
    expect(heldStill({ activatorEvent: touch, delta: { x: 2, y: 3 } })).toBe(true);
    expect(heldStill({ activatorEvent: touch, delta: { x: 0, y: 90 } })).toBe(false);
    expect(heldStill({ activatorEvent: { type: "pointerdown" }, delta: { x: 0, y: 0 } })).toBe(false);
  });
});
