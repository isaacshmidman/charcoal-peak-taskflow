import { describe, expect, it } from "vitest";
import { breathePath, climbPath, expeditionPath, movedTo, partOf, setOffPath } from "./parts";

const part = (path) => partOf(new URLSearchParams(path.split("?")[1] || ""));

describe("the parts of the mountain", () => {
  it("are read back from their own addresses", () => {
    expect(part("/Mountain")).toEqual({ part: "", of: "" });
    expect(part("/Mountain?at=today")).toEqual({ part: "", of: "" });
    expect(part(climbPath())).toEqual({ part: "climb", of: "" });
    expect(part(climbPath("a b&c"))).toEqual({ part: "climb", of: "a b&c" });
    expect(part(expeditionPath("Run & rest"))).toEqual({ part: "way", of: "Run & rest" });
    expect(part(setOffPath("Work"))).toEqual({ part: "expeditions", of: "" });
    expect(part(breathePath({}))).toEqual({ part: "training", of: "" });
    expect(part(breathePath({ breathe: "steady", then: "a&b" }))).toEqual({ part: "training", of: "" });
    expect(new URLSearchParams(breathePath({ then: "a&b" }).split("?")[1]).get("then")).toBe("a&b");
    expect(part("/Mountain?view=nonsense")).toEqual({ part: "", of: "" });
  });

  it("are where the old pages' addresses lead", () => {
    expect(movedTo("/Climb", "")).toBe("/Mountain?view=today");
    expect(movedTo("/Climb", "?view=wall&task=t1")).toBe("/Mountain?climb=t1");
    expect(movedTo("/Climb", "?view=wall")).toBe("/Mountain?climb=");
    expect(movedTo("/Climb", "?view=camp")).toBe("/Mountain?view=camp");
    expect(movedTo("/Climb", "?view=range")).toBe("/Mountain?view=range");
    expect(movedTo("/Expeditions", "")).toBe("/Mountain?view=expeditions");
    expect(movedTo("/Expeditions", "?to=A%20b")).toBe("/Mountain?to=A%20b");
    expect(movedTo("/Expeditions", "?new=Work")).toBe("/Mountain?view=expeditions&new=Work");
  });
});
