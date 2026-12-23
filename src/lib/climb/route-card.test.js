import { describe, expect, it } from "vitest";
import { cardFor, cardTitle, isOnCard, newCard, slotFor, writeOnCard } from "./route-card";

const day = new Date(2026, 11, 24);
const card = () => JSON.parse(newCard(day).schedule_json);

describe("tomorrow's route card", () => {
  it("is an ordinary note, called after the day, with a line for every hour from eight to six", () => {
    const note = newCard(day);
    expect(note.title).toBe("Plan for Thursday, December 24");
    expect(note.title).toBe(cardTitle(day));
    const schedule = JSON.parse(note.schedule_json);
    expect(schedule).toMatchObject({ enabled: true, date: "2026-12-24" });
    expect([schedule.slots[0].start, schedule.slots.at(-1).end, schedule.slots.length]).toEqual([480, 1080, 10]);
  });

  it("starts the way the person's own schedules do", () => {
    const schedule = JSON.parse(newCard(day, { dayStart: 600, dayEnd: 720 }).schedule_json);
    expect([schedule.slots[0].start, schedule.slots.at(-1).end]).toEqual([600, 720]);
  });

  it("is found again by its day, wherever it was made, and not once its schedule is off", () => {
    const mine = { id: "a", ...newCard(day), title: "Renamed" };
    const off = { id: "b", schedule_json: JSON.stringify({ ...card(), enabled: false }) };
    expect(cardFor([{ id: "c", schedule_json: "" }, off, mine], "2026-12-24")).toBe(mine);
    expect(cardFor([off, mine], "2026-12-25")).toBeNull();
  });

  it("writes a task at its own hour, or on the first free line", () => {
    const { schedule } = writeOnCard(card(), { title: "Call the plumber", task_time: "2:00PM" });
    expect(schedule.slots.find((slot) => slot.start === 840).text).toBe("Call the plumber");
    const both = writeOnCard(schedule, { title: "Buy bread" }).schedule;
    expect(both.slots[0].text).toBe("Buy bread");
    expect(isOnCard(both, { title: "  buy   BREAD " })).toBe(true);
    expect(isOnCard(both, { title: "" })).toBe(false);
  });

  it("says when it starts, if the line doesn't, and takes the next free line when its hour is gone", () => {
    const half = writeOnCard(card(), { title: "Dentist", task_time: "2:30PM" }).schedule;
    expect(half.slots.find((slot) => slot.start === 840).text).toBe("Dentist, 2:30 PM");
    expect(half.slots[slotFor(half, { title: "Other", task_time: "2:00PM" })].start).toBe(900);
    // Later than the card goes: anywhere there is room.
    expect(slotFor(half, { title: "Late", task_time: "9:00PM" })).toBe(0);
  });

  it("says so when every line is taken", () => {
    let schedule = card();
    for (let i = 0; i < 10; i += 1) schedule = writeOnCard(schedule, { title: `Task ${i}` }).schedule;
    expect(writeOnCard(schedule, { title: "One more" }).error).toMatch(/Every line is taken/);
  });
});
