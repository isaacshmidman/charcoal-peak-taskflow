import { describe, expect, it } from "vitest";
import { addedElsewhere, dueWords, openTaskNamed, sameTag } from "./task-form-words";

const today = new Date(2026, 11, 17);
const say = (/** @type {string} */ pathname, /** @type {string} */ due_date, more = {}) => addedElsewhere({ due_date }, { pathname, today, ...more });

describe("addedElsewhere", () => {
  it("speaks only when the new task can't be seen from here", () => {
    expect(say("/Today", "2026-12-17")).toBe("");
    expect(say("/Today", "2026-12-18")).toBe("Added to Fri, Dec 18");
    expect(say("/Today", "")).toBe("Added with no date");
    expect(say("/Active", "2027-03-01")).toBe("");
    expect(say("/Notes", "2026-12-17")).toBe("Added to Today");
    expect(say("/Calendar", "2026-12-30")).toBe("");
    expect(say("/Calendar", "2027-01-04")).toBe("Added to Mon, Jan 4, 2027");
    expect(say("/Calendar", "2027-01-04", { chosenDay: "2027-01-04" })).toBe("");
  });
});

describe("the other task with this name", () => {
  it("matches the whole title of an open task only", () => {
    const tasks = [{ id: "a", title: "Milk", status: "done" }, { id: "b", title: "milk ", status: "todo" }];
    expect(openTaskNamed("Milk", tasks)?.id).toBe("b");
    expect(openTaskNamed("Mil", tasks)).toBeNull();
    expect(dueWords("2026-12-18", today)).toBe("due tomorrow");
    expect(dueWords("2026-12-21", today)).toBe("due Monday");
    expect(dueWords("2026-12-30", today)).toBe("due Wed, Dec 30");
  });
});

describe("sameTag", () => {
  it("uses the tag that is there", () => {
    expect(sameTag("Work", ["work"])).toBe("work");
    expect(sameTag("Gym", ["work"])).toBe("Gym");
  });
});
