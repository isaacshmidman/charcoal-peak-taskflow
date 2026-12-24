// @ts-nocheck
import { dogName, look, setLook, tidy, USUAL } from "./look";

describe("what the climber and the dog look like", () => {
  it("keeps only what there is to choose from", () => {
    expect(tidy(null)).toEqual(USUAL);
    expect(tidy({ jacket: "lake", hat: "crown", dog: 7, name: "  Bis   cuit  " })).toEqual({ ...USUAL, jacket: "lake", name: "Bis cuit" });
    expect(tidy({ name: "A very long name for a dog" }).name).toHaveLength(16);
  });

  it("is remembered, one change at a time", () => {
    setLook({ jacket: "moss" });
    setLook({ name: "Biscuit" });
    expect(look()).toMatchObject({ jacket: "moss", name: "Biscuit", hat: "snow" });
    expect(JSON.parse(localStorage.getItem("climbLook"))).toMatchObject({ jacket: "moss", name: "Biscuit" });
    expect(dogName()).toBe("Biscuit");
    setLook(USUAL);
    expect(dogName()).toBe("The dog");
  });
});
