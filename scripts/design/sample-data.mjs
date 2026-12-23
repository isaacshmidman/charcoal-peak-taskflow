/**
 * The made-up account the design export photographs. No real person's
 * tasks ever go into Claude Design. Everything is dated from DAY, so two
 * exports of the same code are the same files, and a difference between
 * them is a difference in the design.
 */

/** The moment every exported page believes it is: a Wednesday morning. */
export const NOW = "2026-12-16T10:20:00";
export const TIME_ZONE = "America/New_York";

/** A day as the app writes it, counted from NOW's. */
const day = (offset) => {
  const d = new Date(`${NOW.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const at = (offset, time) => `${day(offset)}T${time}:00.000Z`;

let next = 0;
const task = (title, due, extra = {}) => ({
  id: `task-${(next += 1)}`,
  title,
  description: "",
  priority_id: "low",
  status: "todo",
  task_type: "one_time",
  recurrence: "none",
  due_date: due === null ? "" : day(due),
  task_time: "",
  tags: [],
  completed_at: "",
  created_date: at(-20, "15:00"),
  ...extra,
});
const done = (title, when, extra = {}) => task(title, when, { status: "done", completed_at: at(when, "15:00"), ...extra });
const event = (title, when, from, to, calendar = "Work", color = "#4f7fc4") => ({
  ...task(title, when, { task_time: from, task_end_time: to }),
  source_kind: "event",
  source_provider: "google",
  source_calendar_id: calendar.toLowerCase(),
  source_calendar_name: calendar,
  source_color_hex: color,
});
const note = (id, title, text, pinned) => ({
  id, title, content_json: "", content_text: text, tags: [], pinned, updated_date: at(-1, "15:00"),
});

export const sampleState = {
  priorities: [
    { id: "high", name: "High", order: 0, color: "red" },
    { id: "medium", name: "Medium", order: 1, color: "blue" },
    { id: "low", name: "Low", order: 2, color: "slate" },
  ],
  savedTags: ["errands", "home", "reading", "work"].map((name) => ({ id: `tag-${name}`, name })),
  tasks: [
    task("Send the invoice", -2, { priority_id: "high", tags: ["work"] }),
    task("Return the library books", -1, { tags: ["errands"] }),
    task("Finish the slides for Thursday", 0, { priority_id: "high", task_time: "2:00PM", task_end_time: "3:30PM", tags: ["work"] }),
    task("Water the plants", 0, { task_type: "recurring", recurrence: "weekly", tags: ["home"] }),
    task("Book the dentist", 0, { priority_id: "medium", tags: ["errands"] }),
    task("Call the landlord about the heating", 0, { priority_id: "medium", task_time: "5:15PM", task_end_time: "5:45PM", tags: ["home"] }),
    task("Pick up the parcel", 1, { tags: ["errands"] }),
    task("Review the contract", 2, { priority_id: "high", task_time: "11:00AM", task_end_time: "12:00PM", tags: ["work"] }),
    task("Buy a birthday present", 3, { priority_id: "medium", tags: ["errands"] }),
    task("Plan next week", 4, { task_type: "recurring", recurrence: "weekly" }),
    task("Back up the laptop", 5, { tags: ["home"] }),
    task("Renew the car insurance", 9, { priority_id: "high", tags: ["home"] }),
    task("Sort the garage", null, { tags: ["home"] }),
    task("Read the last three chapters", null, { tags: ["reading"] }),
    done("File the expenses", -1, { tags: ["work"] }),
    done("Order new filters", -2, { tags: ["home"] }),
    done("Reply to the school", -2),
    event("Team check-in", 0, "9:00AM", "9:30AM"),
    event("Lunch with Sam", 0, "12:30PM", "1:30PM", "Personal", "#3f9d6b"),
    event("Design review", 1, "10:00AM", "11:00AM"),
    event("Yoga", 2, "6:00PM", "7:00PM", "Personal", "#3f9d6b"),
    event("Planning", -2, "1:00PM", "2:00PM"),
    event("Dinner at Mum's", 4, "6:30PM", "9:00PM", "Personal", "#3f9d6b"),
  ],
  notes: [
    note("note-1", "Groceries", "Milk, lemons, rice, coffee", true),
    note("note-2", "Trip ideas", "Lisbon in spring, or the coast", true),
    note("note-3", "Paint colours", "Hall: warm white", false),
  ],
};
