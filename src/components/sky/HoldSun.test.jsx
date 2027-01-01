// @ts-nocheck
import { fireEvent, render, screen } from "@testing-library/react";
import HoldSun from "./HoldSun";

const sun = () => render(<HoldSun x={100} y={100} size={40} says="Lunch" take={() => () => 0} within={{ current: null }} hint over={{ width: 400, lowest: 0 }} />);

describe("the hint over the sun", () => {
  beforeEach(() => localStorage.clear());

  it("is not said again on this device once the sun has been moved", () => {
    const first = sun();
    expect(screen.getByText(/^Drag the (sun|moon)$/)).toBeTruthy();
    fireEvent.keyDown(screen.getByTestId("hold-sun"), { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByTestId("hold-sun"), { key: "Escape" });
    first.unmount();
    sun();
    expect(screen.queryByText(/^Drag the (sun|moon)$/)).toBeNull();
  });
});
