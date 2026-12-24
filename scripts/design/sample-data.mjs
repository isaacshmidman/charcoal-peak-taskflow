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
const note = (id, title, text, pinned, begun = [-1, "15:00"]) => ({
  id, title, content_json: "", content_text: text, tags: [], pinned, created_date: at(...begun), updated_date: at(-1, "15:00"),
});

/** A schedule that runs through a night into a second day. */
const slots = [[7, 9, "Walk"], [9, 12, "Pack"], [12, 16, "Lunch, then the drive"], [16, 21, "Check in and dinner"], [21, 32, "Night train"], [32, 35, "Museum"], [35, 41, "Old town"], [41, 44, "Supper"]];
const schedule = JSON.stringify({
  v: 1, enabled: true, gap: 0, slot: 60, cascade: "shift", now: true, date: day(0),
  slots: slots.map(([start, end, text], index) => ({ id: `slot-${index}`, start: start * 60, end: end * 60, text })),
});

/** A note's page, as the editor keeps it. */
const paragraph = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const bullets = (...items) => ({ type: "bulletList", content: items.map((item) => ({ type: "listItem", content: [paragraph(item)] })) });
const written = (...content) => JSON.stringify({ type: "doc", content });
const deleted = (id, title, when, extra = {}) => ({
  ...task(title, 0), id, task_id: `${id}-source`, deleted_at: at(when, "15:00"), expires_at: at(when + 7, "15:00"), was_completed: false, subtasks: [], ...extra,
});

export const sampleState = {
  // As it is until someone chooses the links.
  gettingAround: "mountain",
  priorities: [
    { id: "high", name: "High", order: 0, color: "red" },
    { id: "medium", name: "Medium", order: 1, color: "blue" },
    { id: "low", name: "Low", order: 2, color: "slate" },
  ],
  savedTags: ["errands", "home", "kitchen", "reading", "work"].map((name) => ({
    id: `tag-${name}`, name, created_date: at(-90, "15:00"),
    // A big goal, partway up.
    ...(name === "kitchen" ? { expedition_json: JSON.stringify({ v: 1, by: day(34), started: day(-18), reached: "" }) } : {}),
  })),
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
    task("Order the worktop", 6, { tags: ["kitchen"] }),
    task("Book the electrician", 12, { tags: ["kitchen"] }),
    task("Paint the walls", 20, { tags: ["kitchen"] }),
    task("Put up the shelves", 27, { tags: ["kitchen"] }),
    task("Cook the first dinner in it", 33, { tags: ["kitchen"] }),
    done("Measure the room", -17, { tags: ["kitchen"] }),
    done("Choose the cupboards", -12, { tags: ["kitchen"] }),
    done("Get three quotes", -4, { tags: ["kitchen"] }),
    done("File the expenses", -1, { tags: ["work"] }),
    done("Order new filters", -2, { tags: ["home"] }),
    done("Reply to the school", -2),
    done("Water the plants", -5, { tags: ["home"] }),
    done("Send the photos to Priya", -6),
    done("Book the train", -7, { tags: ["errands"] }),
    done("Fix the bike light", -8, { tags: ["home"] }),
    done("Return the drill", -16, { tags: ["errands"] }),
    done("Pay the water bill", -23, { tags: ["home"] }),
    done("Renew the passport", -40, { tags: ["errands"] }),
    done("Hand in the budget", -44, { tags: ["work"] }),
    done("Paint the fence", -70, { tags: ["home"] }),
    event("Team check-in", 0, "9:00AM", "9:30AM"),
    event("Lunch with Sam", 0, "12:30PM", "1:30PM", "Personal", "#3f9d6b"),
    event("Design review", 1, "10:00AM", "11:00AM"),
    event("Yoga", 2, "6:00PM", "7:00PM", "Personal", "#3f9d6b"),
    event("Planning", -2, "1:00PM", "2:00PM"),
    event("Dinner at Mum's", 4, "6:30PM", "9:00PM", "Personal", "#3f9d6b"),
  ],
  notes: [
    {
      ...note("note-1", "Groceries", "For Sunday Milk, lemons, rice, coffee", true, [-2, "21:35"]),
      content_json: written(heading("For Sunday"), bullets("Milk", "Lemons", "Rice", "Coffee"), paragraph("Ask Sam whether they are bringing dessert.")),
    },
    note("note-2", "Trip ideas", "Lisbon in spring, or the coast", true, [-7, "12:25"]),
    note("note-3", "Paint colours", "Hall: warm white", false, [-23, "17:10"]),
    { ...note("note-4", "Weekend away", "", false, [-16, "03:20"]), schedule_json: schedule },
  ],
  deletedTasks: [
    deleted("deleted-1", "Cancel the old gym membership", -1),
    deleted("deleted-2", "Print the tickets", -3, { was_completed: true, status: "done" }),
  ],
  deletedNotes: [
    { ...note("deleted-note-1", "Packing list", "Charger, umbrella", false), note_id: "note-old", deleted_at: at(-2, "15:00"), expires_at: at(5, "15:00") },
  ],
  attachments: [
    { id: "file-1", task_id: "task-3", filename: "slides.pdf", mime_type: "application/pdf", size_bytes: 4_200_000, is_image: false },
    { id: "file-2", task_id: "task-8", filename: "contract.pdf", mime_type: "application/pdf", size_bytes: 860_000, is_image: false },
  ],
  // The person who runs the server sees everything Settings has.
  currentUser: { id: "sample-user", email: "sam@example.com", role: "admin" },
  serverStatus: {
    backup: { on: true, newest: at(0, "08:00"), count: 14, age_hours: 7, sound: true, problems: [], second_drive: { newest: "x", failure: null }, rehearsal: { at: at(-2, "15:00"), backup: "x", ok: true, problems: [] } },
    timings: { requests: 1204, half_ms: 9, p95_ms: 28, slow: 0, failed: 0, since: at(0, "14:20") },
  },
  aiGrants: [
    { id: "grant-1", kind: "oauth", label: "Claude", can_write: true, time_zone: TIME_ZONE, created_date: at(-12, "15:00"), last_used_at: at(-1, "15:00"), redirect_host: "claude.ai", status: "active" },
  ],
  aiActivity: [
    { id: "activity-1", app: "Claude", tool: "update_task", summary: "Changed “Review the contract”: date Thu 17 Dec → Fri 18 Dec.", created_date: at(-1, "15:00"), undo: "available" },
  ],
  aiConnectRequests: { sample: { client_name: "Claude", redirect_uri: "https://claude.ai/api/mcp/auth_callback", wants_changes: true, state: "sample" } },
};

/** What the tests' stand-in backend keeps but has no setting for. */
export const sampleExtras = {
  foundFiles: sampleState.attachments.map((file) => ({ ...file, task_title: sampleState.tasks.find((one) => one.id === file.task_id).title })),
  notificationSettings: {
    enabled: true, timeZone: TIME_ZONE, timedOffsetMinutes: 0, allDayEnabled: true, allDayTime: "9:00AM", includeExternalEvents: false, missedGraceMinutes: 120,
  },
  sessions: [
    { id: "session-1", device: "Chrome on Mac", ip_address: "192.0.2.10", signed_in_with: "google", signed_in_at: at(-6, "15:00"), last_active_at: at(0, "15:15"), current: true },
    { id: "session-2", device: "Safari on iPhone", ip_address: "192.0.2.11", signed_in_with: "google", signed_in_at: at(-9, "15:00"), last_active_at: at(-1, "15:00"), current: false },
  ],
};
