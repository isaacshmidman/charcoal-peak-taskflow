import { beside } from "./FinishBurst";

describe("where the metres come up", () => {
  it("before the ticked box, within the height of its row", () => {
    expect(beside({ left: 400, right: 422, top: 300, height: 22 })).toEqual({ right: window.innerWidth - 394, top: 302 });
  });

  it("after it where the box is at the edge of the screen", () => {
    expect(beside({ left: 18, right: 40, top: 300, height: 22 })).toEqual({ left: 46, top: 302 });
  });
});

describe("on a phone", () => {
  const wide = window.innerWidth;
  beforeAll(() => { window.innerWidth = 390; });
  afterAll(() => { window.innerWidth = wide; });

  it("at the row's end, as wide as the date it covers", () => {
    expect(beside({ left: 18, right: 40, top: 300, height: 22, end: { right: 370, middle: 311, width: 64 } }))
      .toEqual({ right: 20, top: 302, minWidth: 64, justifyContent: "center" });
  });

  it("beside the box where there is no row", () => {
    expect(beside({ left: 18, right: 40, top: 300, height: 22, end: null })).toEqual({ left: 46, top: 302 });
  });
});
