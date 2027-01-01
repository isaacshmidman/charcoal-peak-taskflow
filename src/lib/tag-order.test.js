import { beforeEach, describe, expect, it, vi } from "vitest";
import { noteTagOpened, orderTags, pinnedFirst, PINS_CHANGED, togglePin } from "@/lib/tag-order";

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

describe("the board's order", () => {
  it("puts pinned tags first, in the order pinned, and says when that changes", () => {
    const heard = vi.fn();
    window.addEventListener(PINS_CHANGED, heard);
    togglePin("work");
    togglePin("garden");
    expect(pinnedFirst(["errands", "garden", "home", "work"])).toEqual(["work", "garden", "errands", "home"]);
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener(PINS_CHANGED, heard);
  });
});
