import { beside } from "./FinishBurst";

describe("where the metres come up", () => {
  it("before the ticked box, within the height of its row", () => {
    expect(beside({ left: 400, right: 422, top: 300, height: 22 })).toEqual({ right: window.innerWidth - 394, top: 302 });
  });

  it("after it where the box is at the edge of the screen", () => {
    expect(beside({ left: 18, right: 40, top: 300, height: 22 })).toEqual({ left: 46, top: 302 });
  });
});
