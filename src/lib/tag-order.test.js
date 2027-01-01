import { beforeEach, describe, expect, it } from "vitest";
import { noteTagOpened, orderTags, togglePin } from "@/lib/tag-order";

const tags = [{ tag: "a" }, { tag: "b" }, { tag: "c" }];
const order = () => orderTags(tags).map((each) => each.tag);

beforeEach(() => localStorage.clear());

describe("tag order", () => {
  it("puts the most opened first, and pins above them", () => {
    expect(order()).toEqual(["a", "b", "c"]);
    noteTagOpened("c");
    noteTagOpened("c");
    noteTagOpened("b");
    expect(order()).toEqual(["c", "b", "a"]);
    togglePin("a");
    expect(order()).toEqual(["a", "c", "b"]);
    togglePin("a");
    expect(order()).toEqual(["c", "b", "a"]);
  });
});
