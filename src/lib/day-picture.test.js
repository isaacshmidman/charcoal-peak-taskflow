import { describe, expect, it } from "vitest";
import { dayPath } from "./day-path";
import { clock, dayLead, daySpan, fitRows, fullClock, greeting, placeLabels, spread, onAt } from "./day-picture";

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
    expect(dayLead({ rows: [lunch], minutes: 620, today: 4, late: 2 })).toBe("Nothing until Lunch with Sam at 12:30 PM. Four things today, and two still with you from before.");
    expect(dayLead({ rows: [lunch], minutes: 760, today: 0, late: 1 })).toBe("Lunch with Sam until 1:30 PM. One still with you from before.");
    expect(dayLead({ rows: [lunch], minutes: 900, today: 1, late: 0 })).toBe("Nothing more on the clock. One thing today.");
    expect(dayLead({ rows: [], minutes: 900, today: 0, late: 0 })).toBe("Nothing due today.");
    expect([greeting(60), greeting(299), greeting(620), greeting(1000), greeting(1200)]).toEqual(["Still up?", "Still up?", "Good morning", "Good afternoon", "Good evening"]);
  });

  it("says when today is done, and how tomorrow starts", () => {
    const dentist = { ...row(1020), title: "Dentist" };
    const day = { rows: [], minutes: 1200, today: 0, late: 0 };
    expect(dayLead({ ...day, done: 3, tomorrow: dentist })).toBe("That\u2019s today done. Tomorrow starts with Dentist at 5:00 PM.");
    expect(dayLead({ ...day, done: 3 })).toBe("That\u2019s today done.");
    expect(dayLead({ ...day, tomorrow: dentist })).toBe("Nothing due today. Tomorrow starts with Dentist at 5:00 PM.");
    // Not while something is still left.
    expect(dayLead({ ...day, today: 1, done: 3, tomorrow: dentist })).toBe("One thing today.");
  });
});

describe("names on the arc", () => {
  const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it("puts a name under its point, over it when crowded, and none when there's no room", () => {
    const at = [100, 130, 160, 400].map((x) => ({ x, y: 100 }));
    const places = placeLabels(at, { width: 600, label: { width: 100, height: 40 } });
    expect(places.map((p) => p?.side ?? null)).toEqual(["under", "over", null, "under"]);
  });

  // The arc as DayArc draws it on a computer (with titles) and on a phone (times alone).
  /** @type {[number, number, { width: number, height: number }, number | null][]} */
  const screens = [
    [1280, 250, { width: 134, height: 60 }, 6],
    [1440, 250, { width: 134, height: 60 }, 6],
    [390, 200, { width: 64, height: 15 }, null],
    [360, 132, { width: 64, height: 15 }, null],
  ];
  screens.forEach(([width, height, label, lead]) => it(`never lays one name on another at ${width} wide`, () => {
    const path = dayPath({ width, side: 60, base: height - 26, rise: height - 120, floor: height + 60, span: { from: 420, to: 1140 } });
    // Several at nearly the same time, some at the very same, and at both ends.
    const starts = [430, 440, 600, 600, 605, 620, 660, 700, 705, 900, 1100, 1110, 1120, 1130];
    const points = starts.map((minute) => { const [x, y] = path.point(path.along(minute)); return { x, y }; });
    const placed = placeLabels(points, { width, label, lead });
    const boxes = placed.filter(Boolean);
    expect(boxes.length).toBeGreaterThan(2);
    for (let i = 0; i < boxes.length; i += 1) {
      expect(boxes[i].left).toBeGreaterThanOrEqual(0);
      expect(boxes[i].right).toBeLessThanOrEqual(width);
      for (let j = i + 1; j < boxes.length; j += 1) expect(overlap(boxes[i], boxes[j])).toBe(false);
    }
  }));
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
