import { describe, expect, it } from "vitest";
import { clock, dayLead, daySpan, fitRows, fullClock, greeting, labelSides, spread, onAt } from "./day-picture";

const sun = { sunrise: 436, sunset: 989, dawn: 405, dusk: 1020, noon: 712, always: null };
const row = (start, end = null) => ({ id: String(start), title: "x", start, end });

describe("the day as a picture", () => {
  it("shows from sunrise to after dark, and further when something is there", () => {
    expect(daySpan([], 620, sun)).toEqual({ from: 420, to: 1095 });
    expect(daySpan([row(300, 330)], 620, sun).from).toBe(270);
    // Something that runs past midnight ends the picture at midnight, not after it.
    expect(daySpan([row(1380, 1530)], 620, sun).to).toBe(1440);
    expect(daySpan([], 1430, sun).to).toBe(1440);
  });

  it("keeps things at their true place, and apart when they crowd", () => {
    expect(spread([10, 200], [40, 40], 0, 500)).toEqual([10, 200]);
    expect(spread([100, 110, 300], [40, 40, 40], 0, 500)).toEqual([100, 140, 300]);
    // Crowded against the end, they are pushed back up.
    expect(spread([460, 470], [40, 40], 0, 500)).toEqual([420, 460]);
  });

  it("drops what is over first when there isn't room", () => {
    const rows = [row(480, 500), row(540, 560), row(700), row(800), row(900)];
    const { shown, hidden } = fitRows(rows, 620, 4);
    expect(shown.map((r) => r.start)).toEqual([540, 700, 800, 900]);
    expect(hidden).toBe(1);
    expect(fitRows(rows, 0, 3).shown.map((r) => r.start)).toEqual([480, 540, 700]);
  });

  it("says the time", () => {
    expect([clock(0), clock(785), fullClock(785), fullClock(1470)]).toEqual(["12:00", "1:05", "1:05 PM", "12:30 AM"]);
  });

  it("says what is next and how much there is", () => {
    const lunch = { ...row(750, 810), title: "Lunch with Sam" };
    expect(dayLead({ rows: [lunch], minutes: 620, today: 4, late: 2 })).toBe("Nothing until Lunch with Sam at 12:30. Four things today, and two still with you from before.");
    expect(dayLead({ rows: [lunch], minutes: 760, today: 0, late: 1 })).toBe("Lunch with Sam until 1:30. One still with you from before.");
    expect(dayLead({ rows: [lunch], minutes: 900, today: 1, late: 0 })).toBe("Nothing more on the clock. One thing today.");
    expect(dayLead({ rows: [], minutes: 900, today: 0, late: 0 })).toBe("Nothing due today.");
    expect([greeting(60), greeting(620), greeting(1000), greeting(1200)]).toEqual(["Still up", "Good morning", "Good afternoon", "Good evening"]);
  });

  it("puts a label under its point, over it when crowded, and none when there's no room", () => {
    expect(labelSides([0, 50, 60, 130], 100)).toEqual(["under", "over", null, "under"]);
  });
});

describe("onAt", () => {
  const rows = [
    { id: "a", title: "Check-in", start: 540, end: 570 },
    { id: "b", title: "Lunch", start: 750, end: 810 },
    { id: "c", title: "Any time", start: null, end: null },
    { id: "d", title: "Call", start: 800, end: null },
  ];
  it("says what is on, or how long until something is", () => {
    expect(onAt(rows, 545)).toBe("Check-in");
    expect(onAt(rows, 570)).toBe("Free until 12:30 PM");
    expect(onAt(rows, 760)).toBe("Lunch");
    // The one that began last, and a thing with no end is on for a while.
    expect(onAt(rows, 805)).toBe("Call");
    expect(onAt(rows, 1000)).toBe("Nothing more on the clock");
    expect(onAt([rows[2]], 600)).toBe("Nothing on the clock");
  });
});
