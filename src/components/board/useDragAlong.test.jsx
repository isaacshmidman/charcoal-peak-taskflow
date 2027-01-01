import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDragAlong } from "./useDragAlong";

function Land() {
  const { handlers } = useDragAlong();
  return (
    <div data-testid="land" {...handlers}>
      <div data-row-id="a">A task</div>
      <p>Grass</p>
    </div>
  );
}

const wide = () => {
  render(<Land />);
  const land = screen.getByTestId("land");
  Object.defineProperties(land, { scrollWidth: { value: 900 }, clientWidth: { value: 300 }, clientHeight: { value: 500 } });
  land.scrollLeft = 100;
  return land;
};
const pull = (on, land, pointerType = "mouse") => {
  fireEvent.pointerDown(on, { pointerType, button: 0, clientX: 200, clientY: 40 });
  fireEvent.pointerMove(land, { pointerType, clientX: 150, clientY: 40 });
};
// jsdom has no PointerEvent of its own: a mouse event carries the same facts.
window.PointerEvent ??= /** @type {any} */ (class extends MouseEvent {
  constructor(type, init = {}) {
    super(type, init);
    Object.assign(this, { pointerType: init.pointerType, pointerId: init.pointerId });
  }
});

describe("pulling the land sideways", () => {
  it("moves it with the mouse, and stops when let go", () => {
    const land = wide();
    pull(screen.getByText("Grass"), land);
    expect(land.scrollLeft).toBe(150);
    fireEvent.pointerUp(land, { pointerType: "mouse" });
    fireEvent.pointerMove(land, { pointerType: "mouse", clientX: 20 });
    expect(land.scrollLeft).toBe(150);
  });

  it("leaves a task's drag, and a finger, alone", () => {
    const land = wide();
    pull(screen.getByText("A task"), land);
    expect(land.scrollLeft).toBe(100);
    pull(screen.getByText("Grass"), land, "touch");
    expect(land.scrollLeft).toBe(100);
  });
});
