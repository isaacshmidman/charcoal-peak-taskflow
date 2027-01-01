import { expect, test, type Locator, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";
import { closeDialogWithEscape } from "./utils/dialogs";
import { holdToast, toastSays } from "./utils/toast";

/**
 * Notes, end to end. Until these existed, Notes was the one area of the
 * app with no browser tests at all.
 */

const defaultPriority = { id: "priority-1", name: "Medium", order: 1, color: "slate" };

const note = (overrides: Record<string, any> = {}) => ({
  id: "note-1",
  title: "Groceries",
  content_json: "",
  content_text: "",
  tags: [],
  pinned: false,
  priority_id: "",
  created_date: new Date(Date.now() - 60_000).toISOString(),
  updated_date: new Date(Date.now() - 60_000).toISOString(),
  ...overrides,
});

const editorBody = (page: Page) => page.getByTestId("note-scroll").locator(".tiptap-prose");

/** The text the editor itself has selected (what Make task reads). */
const editorSelection = (page: Page) =>
  page.evaluate(() => {
    const editor = (document.querySelector('[data-testid="note-scroll"] .tiptap-prose') as any)?.editor;
    if (!editor) return null;
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to);
  });

/**
 * Select the first `text.length` characters of the note from the start of
 * the line, and don't move on until the editor itself holds that
 * selection. On a busy CI runner the keys can race the editor: it has
 * taken in only part of the selection ("Call th", a click landing too
 * early), or none of it (the keys arriving before it had focus). Checking
 * once didn't cover the second, so select, wait a moment for the editor to
 * catch up, and start over if it hasn't.
 */
async function selectFromLineStart(page: Page, text: string) {
  await expect(async () => {
    await editorBody(page).click();
    await page.keyboard.press("Home");
    for (let i = 0; i < text.length; i += 1) await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(() => editorSelection(page), { timeout: 3_000 }).toBe(text);
  }).toPass({ timeout: 20_000 });
}

async function swipeAway(page: Page, row: Locator) {
  const box = (await row.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.02, box.y + box.height / 2, { steps: 18 });
  await page.mouse.up();
}

test("a new note autosaves what you type and is still there after a reload", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority] });
  await page.goto("/Notes");

  await page.getByTestId("new-note-button").click();
  await page.getByTestId("note-title-input").fill("Groceries");
  await editorBody(page).click();
  await page.keyboard.type("milk and bread");

  await expect.poll(async () => (await api.getState()).notes.find((n) => n.title === "Groceries")?.content_text)
    .toBe("milk and bread");

  await page.reload();
  await expect(page.locator('[data-testid^="note-row-"]').filter({ hasText: "Groceries" })).toBeVisible();
  await expect(editorBody(page)).toContainText("milk and bread");
});

test("New note gives you a real blank note straight away", async ({ page }) => {
  // By design (Apple Notes style): the blank page is already a note. It is
  // still the open one after a reload; only going elsewhere throws it away.
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority] });
  await page.goto("/Notes");
  await page.getByTestId("new-note-button").click();
  await expect.poll(async () => (await api.getState()).notes.length).toBe(1);
  await page.reload();
  await expect(page.locator('[data-testid^="note-row-"]')).toHaveCount(1);
});

test("Today's page begins once, with what was climbed, and is gone back to after that", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T15:20:00"));
  const api = await installMockBackend(page, {
    tasks: [
      { id: "t", title: "Send the invoice", description: "", priority_id: "priority-1", status: "done", task_type: "one_time", recurrence: "none", due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: new Date("2026-12-16T10:00:00").toISOString() },
    ],
    notes: [note({ id: "groceries", created_date: "2026-12-10T12:00:00.000Z", updated_date: "2026-12-10T12:00:00.000Z" })],
    priorities: [defaultPriority],
  });
  await page.goto("/Notes");
  await page.getByTestId("todays-page").click();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Wednesday, December 16");
  await expect(editorBody(page)).toContainText("Send the invoice");
  await expect(page.getByTestId("page-head")).toContainText("Dec 16");

  await page.getByTestId("note-row-groceries").click();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Groceries");
  await page.getByTestId("todays-page").click();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Wednesday, December 16");
  expect((await api.getState()).notes).toHaveLength(2);
});

test("selected note text becomes a task, and the span tracks that task", async ({ page }) => {
  const api = await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    notes: [note({ content_text: "Call the plumber tomorrow" })],
  });
  await page.goto("/Notes");

  await selectFromLineStart(page, "Call the plumber");
  await page.getByTestId("richtext-make-task").click();

  await expect(page.getByTestId("task-form-title")).toHaveValue("Call the plumber");
  await page.getByTestId("task-form-submit").click();
  await expect(page.getByTestId("task-form-dialog")).toBeHidden();

  await expect.poll(async () => (await api.getState()).tasks.find((t) => t.title === "Call the plumber"))
    .toBeTruthy();
  const task = (await api.getState()).tasks.find((t) => t.title === "Call the plumber")!;

  // The span is linked to that task in the saved note, and drawn as open.
  await expect.poll(async () => (await api.getState()).notes[0].content_json).toContain(task.id);
  await expect(editorBody(page).locator(".task-link-open")).toHaveText("Call the plumber");

  // Completing the task anywhere strikes the span through.
  await page.evaluate((id) => {
    const backend = (window as any).__TASKFLOW_E2E_BACKEND__;
    backend.state.tasks.find((t: any) => t.id === id).status = "done";
    window.localStorage.setItem("__taskflow_e2e_backend__", JSON.stringify(backend));
  }, task.id);
  await page.reload();
  await expect(editorBody(page).locator(".task-link-done")).toHaveText("Call the plumber");
});

test("cancelling Make task links nothing and creates nothing", async ({ page }) => {
  const api = await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    notes: [note({ content_text: "Call the plumber tomorrow" })],
  });
  await page.goto("/Notes");
  await selectFromLineStart(page, "Call the plumber");
  await page.getByTestId("richtext-make-task").click();
  await page.getByTestId("task-form-cancel").click();
  await expect(page.getByTestId("task-form-dialog")).toBeHidden();

  // Edit the note afterwards, so a stale span would have been saved if kept.
  await editorBody(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" please");
  await expect.poll(async () => (await api.getState()).notes[0].content_text).toContain("please");
  expect((await api.getState()).tasks).toHaveLength(0);
  expect((await api.getState()).notes[0].content_json).not.toContain("taskLink");
  await expect(editorBody(page).locator(".task-link-open")).toHaveCount(0);
});

test("swiping a note away deletes it, and Undo brings it back", async ({ page }) => {
  const api = await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    notes: [note({ id: "keep", title: "Keep me" }), note({ id: "bye", title: "Delete me" })],
  });
  await page.goto("/Notes");

  const toast = await holdToast(page);
  await swipeAway(page, page.getByTestId("note-row-bye"));
  await expect(page.getByTestId("delete-toast")).toContainText("Note deleted");
  await expect.poll(async () => (await api.getState()).notes.map((n) => n.title)).toEqual(["Keep me"]);
  expect((await api.getState()).deletedNotes.map((n) => n.title)).toEqual(["Delete me"]);

  await page.getByTestId("delete-toast-undo").click();
  await toast.release();
  await expect.poll(async () => (await api.getState()).notes.map((n) => n.title).sort()).toEqual(["Delete me", "Keep me"]);
  await expect.poll(async () => (await api.getState()).deletedNotes).toHaveLength(0);
});

/** Three notes, newest first: One, Two, Three. */
const threeNotes = () =>
  ["one", "two", "three"].map((id, i) =>
    note({ id, title: id[0].toUpperCase() + id.slice(1), updated_date: new Date(Date.now() - (i + 1) * 60_000).toISOString() }));

test("a deleted note leaves the list at once, however slow the server, and only one copy is kept", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: threeNotes() });
  await page.goto("/Notes");
  await expect(page.getByTestId("note-row-two")).toBeVisible();
  await page.evaluate(() => { (window as any).__TASKFLOW_E2E_SAVE_DELAY__ = 2000; });

  // Two presses on the same button, as an impatient hand does.
  await page.getByTestId("delete-note-two").evaluate((button: HTMLElement) => { button.click(); button.click(); });
  await expect(page.getByTestId("note-row-two")).toHaveCount(0, { timeout: 1000 });
  expect((await api.getState()).deletedNotes).toHaveLength(0); // the server hasn't answered yet

  await expect.poll(async () => (await api.getState()).notes.map((n) => n.id)).toEqual(["one", "three"]);
  expect((await api.getState()).deletedNotes).toHaveLength(1);
});

test("deleting another note leaves the one you're reading open", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: threeNotes() });
  await page.goto("/Notes");
  await page.getByTestId("note-row-two").click();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Two");

  await page.getByTestId("note-row-one").focus();
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("note-row-one")).toHaveCount(0);
  await expect(page.getByTestId("note-title-input")).toHaveValue("Two");
});

test("deleting the open note keeps the last words typed, opens the next one, and Undo reopens it", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: threeNotes() });
  await page.goto("/Notes");
  await page.getByTestId("note-row-two").click();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Two");

  const toast = await holdToast(page);
  await editorBody(page).click();
  await page.keyboard.type("the last words");
  // Straight away, before the typing has been saved.
  await page.getByTestId("delete-note-two").evaluate((button: HTMLElement) => button.click());
  await expect(page.getByTestId("note-title-input")).toHaveValue("Three");
  await expect.poll(async () => (await api.getState()).deletedNotes.map((n) => n.content_text)).toEqual(["the last words"]);

  await page.getByTestId("delete-toast-undo").click();
  await toast.release();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Two");
  await expect(editorBody(page)).toContainText("the last words");
});

test("a note that couldn't be deleted comes back, and says so", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: threeNotes() });
  await page.goto("/Notes");
  await expect(page.getByTestId("note-row-two")).toBeVisible();
  await page.evaluate(() => { (window as any).__TASKFLOW_E2E_SAVE_FAILS__ = "deletedNotes"; });
  await toastSays(page, "couldn't be deleted", () =>
    page.getByTestId("delete-note-two").evaluate((button: HTMLElement) => button.click()));
  await expect(page.getByTestId("note-row-two")).toBeVisible();
  expect((await api.getState()).notes).toHaveLength(3);
});

test("search finds a note by what's in it, not just its title", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    notes: [
      note({ id: "a", title: "Alpha", content_text: "the zebra crossing" }),
      note({ id: "b", title: "Beta", content_text: "nothing here" }),
    ],
  });
  await page.goto("/Notes");
  await page.getByRole("button", { name: "Search notes" }).click();
  await page.keyboard.type("zebra");
  await expect(page.getByTestId("note-row-a")).toBeVisible();
  await expect(page.getByTestId("note-row-b")).toHaveCount(0);
});

test("on a phone, choosing Notes in the nav goes back from a note to the list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note()] });
  await page.goto("/Notes");

  await page.getByTestId("note-row-note-1").click();
  await expect(page.getByTestId("note-back")).toBeVisible();

  // Notes is the fourth place, so on a phone it sits under More, which wears its name.
  await page.getByRole("button", { name: "Notes, and more", exact: true }).click();
  await page.getByRole("link", { name: "Notes", exact: true }).filter({ visible: true }).click();
  await expect(page.getByTestId("note-row-note-1")).toBeVisible();
  await expect(page.getByTestId("note-back")).toBeHidden();
});

// ── Schedule Builder ────────────────────────────────────────────────────

const slots = (page: Page) => page.getByTestId("schedule-slot");
/** "7:00 AM – 8:00 AM" for each slot, from its start field's name. */
const slotRanges = (page: Page) =>
  page.getByTestId("slot-start").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")!.replace("Start of ", "")));
const savedSchedule = async (api: Awaited<ReturnType<typeof installMockBackend>>, id: string) => {
  const stored = (await api.getState()).notes.find((n) => n.id === id)?.schedule_json;
  return stored ? JSON.parse(stored) : null;
};

test("Schedule turns a note into the day by the hour, and typing a new end moves the slots after it", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note({ title: "Saturday" })] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();

  await expect(slots(page)).toHaveCount(24);
  const ranges = await slotRanges(page);
  expect(ranges.slice(0, 2)).toEqual(["12:00 AM – 1:00 AM", "1:00 AM – 2:00 AM"]);
  expect(ranges.at(-1)).toBe("11:00 PM – 12:00 AM");

  // 7:00 – 8:00 AM: click the end's hour, type 07 then 30. An end is after
  // its start, so the bare 7 reads as PM until the minutes make it 7:30 AM.
  const endHour = page.getByRole("textbox", { name: "End of 7:00 AM – 8:00 AM, hour" });
  await endHour.click();
  await expect(endHour).toBeFocused();
  await page.keyboard.type("07");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await toastSays(page, "Adjusted 16 other slots and added 1 empty slot.", () => page.keyboard.type("30"));
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect((await slotRanges(page)).slice(7, 10)).toEqual(["7:00 AM – 7:30 AM", "7:30 AM – 8:30 AM", "8:30 AM – 9:30 AM"]);

  await page.getByRole("textbox", { name: "What’s happening 7:00 AM – 7:30 AM" }).fill("Breakfast");
  await expect.poll(async () => (await savedSchedule(api, "note-1"))?.slots.find((s: any) => s.text === "Breakfast"))
    .toMatchObject({ start: 7 * 60, end: 7 * 60 + 30 });

  await page.reload();
  await expect(page.getByTestId("note-row-note-1")).toContainText("7:00 AM Breakfast");
  await expect(page.getByRole("textbox", { name: "What’s happening 7:00 AM – 7:30 AM" })).toHaveValue("Breakfast");
});

test("a start after its end is put back, with the reason", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note()] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();

  const startHour = page.getByRole("textbox", { name: "Start of 7:00 AM – 8:00 AM, hour" });
  await startHour.click();
  await expect(startHour).toBeFocused();
  await page.keyboard.type("9");
  // Neither 9 o'clock is before 8:00 AM, and the field says so under it.
  await expect(startHour).toHaveValue("9");
  await expect(page.getByRole("alert")).toHaveText("The start has to be before the end (8:00 AM).");

  // Leaving the field puts 7:00 back and gives the reason in a toast.
  await toastSays(page, "The start has to be before the end (8:00 AM).", () => page.getByTestId("note-title-input").click());
  await expect(startHour).toHaveValue("7");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect((await slotRanges(page))[7]).toBe("7:00 AM – 8:00 AM");
});

test("Advanced settings: a 5-minute gap ends every slot 5 minutes before the next", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note()] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await page.getByRole("button", { name: "Advanced settings" }).click();
  await page.getByTestId("gap-5").click();

  expect((await slotRanges(page)).slice(0, 2)).toEqual(["12:00 AM – 12:55 AM", "1:00 AM – 1:55 AM"]);
  await expect.poll(async () => (await savedSchedule(api, "note-1"))?.gap).toBe(5);

  // Only the slot next to a change moves, when chosen.
  await page.getByRole("radio", { name: /Only change the slot next to it/ }).click();
  await closeDialogWithEscape(page, page.getByTestId("schedule-settings-panel"));
  await page.getByRole("textbox", { name: "End of 7:00 AM – 7:55 AM, minutes" }).click();
  await page.keyboard.type("25");
  expect((await slotRanges(page)).slice(7, 10)).toEqual(["7:00 AM – 7:25 AM", "7:30 AM – 8:55 AM", "9:00 AM – 9:55 AM"]);
});

test("switching Schedule off shows the note's text again, untouched", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    notes: [note({ content_text: "Pack the tent" })],
  });
  await page.goto("/Notes");
  await expect(editorBody(page)).toContainText("Pack the tent");
  const toggle = page.getByRole("switch", { name: "Schedule builder" });
  await toggle.click();
  await expect(page.getByText("This note’s text is kept. Press the clock to see it.")).toBeVisible();
  await toggle.click();
  await expect(editorBody(page)).toContainText("Pack the tent");
  await expect(slots(page)).toHaveCount(0);
});

test("the day's start and end in Advanced settings change how many slots there are", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note()] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await page.getByRole("button", { name: "Advanced settings" }).click();

  // "7 to 11": an hour typed without AM or PM from 7 to 11 is the morning.
  await page.getByRole("textbox", { name: "Day starts, hour" }).click();
  await page.keyboard.type("7");
  await page.getByRole("textbox", { name: "Day ends, hour" }).click();
  await page.keyboard.type("11");
  await page.keyboard.press("Enter");
  await expect(slots(page)).toHaveCount(4);
  const ranges = await slotRanges(page);
  expect([ranges[0], ranges.at(-1)]).toEqual(["7:00 AM – 8:00 AM", "10:00 AM – 11:00 AM"]);

  // "7 to 1": 12 to 6 is the afternoon.
  await page.getByRole("textbox", { name: "Day ends, hour" }).click();
  await page.keyboard.type("1");
  await page.keyboard.press("Enter");
  await expect(slots(page)).toHaveCount(6);
  expect((await slotRanges(page)).at(-1)).toBe("12:00 PM – 1:00 PM");
});

test("a schedule runs past midnight, over several days, and onto the calendar", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note({ id: "trip", title: "Trip" })] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();

  // 11 PM to midnight becomes 11 PM to 1:30 AM the next day.
  await page.getByRole("textbox", { name: "What’s happening 11:00 PM – 12:00 AM" }).fill("Night train");
  await page.getByRole("textbox", { name: "End of 11:00 PM – 12:00 AM, hour" }).click();
  await page.keyboard.type("0130");
  await expect(page.getByTestId("slot-next-day")).toHaveText("+1");
  await expect.poll(async () => (await savedSchedule(api, "trip"))?.slots.at(-1)).toMatchObject({ start: 23 * 60, end: 25 * 60 + 30 });

  // Another day: it gets a heading, and what's on it is its own.
  await page.getByTestId("schedule-add-day").click();
  await expect(page.getByTestId("schedule-day")).toHaveCount(3);
  await page.getByRole("textbox", { name: "What’s happening Day 2, 9:00 AM – 10:00 AM" }).fill("Museum");

  // The first day gets a date, and the headings say which days they are.
  await page.getByTestId("schedule-date").click();
  await page.getByRole("gridcell", { name: "15", exact: true }).click();
  await expect(page.getByTestId("schedule-day").nth(1)).toContainText(/, \w{3} 16/);
  await expect.poll(async () => (await savedSchedule(api, "trip"))?.date).toMatch(/-15$/);

  // The last day comes off; one with something on it stays.
  await page.getByRole("button", { name: /^Remove / }).click();
  await expect(page.getByTestId("schedule-day")).toHaveCount(2);

  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByTestId("add-to-calendar-confirm").click();
  await expect
    .poll(async () => (await api.getState()).tasks.map((t: any) => `${t.title} ${t.due_date.slice(-2)} ${t.task_time}-${t.task_end_time}`).sort())
    .toEqual(["Museum 16 9:00AM-10:00AM", "Night train 15 11:00PM-1:30AM"]);
});

test("a pinned setting is where every new schedule starts", async ({ page }) => {
  // Not "note-1": the mock numbers the notes it creates the same way.
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note({ id: "routine", title: "Routine" })] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await page.getByRole("button", { name: "Advanced settings" }).click();
  await page.getByRole("textbox", { name: "Day starts, hour" }).click();
  await page.keyboard.type("7");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Pin when the day starts for every new schedule" }).click();
  await expect(page.getByRole("button", { name: "Pin when the day starts for every new schedule" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => ((await api.getState()) as any).scheduleDefaults).toEqual({ dayStart: 7 * 60 });
  await closeDialogWithEscape(page, page.getByTestId("schedule-settings-panel"));

  await page.getByTestId("new-note-button").click();
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await expect(slots(page)).toHaveCount(17);
  expect((await slotRanges(page))[0]).toBe("7:00 AM – 8:00 AM");
});

test("Add to calendar turns filled slots into tasks on the day chosen, once, and Undo takes them back", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [defaultPriority], notes: [note({ id: "plan", title: "Plan" })] });
  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await page.getByRole("textbox", { name: "What’s happening 7:00 AM – 8:00 AM" }).fill("Breakfast");
  await page.getByRole("textbox", { name: "What’s happening 9:00 AM – 10:00 AM" }).fill("Gym");

  const tomorrow = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const added = async () =>
    (await api.getState()).tasks.filter((t: any) => t.due_date === tomorrow).map((t: any) => `${t.title} ${t.task_time}-${t.task_end_time}`).sort();

  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await page.getByRole("checkbox", { name: "Add Gym" }).click();
  await expect(page.getByRole("checkbox", { name: "Add Gym" })).toHaveAttribute("aria-checked", "false");
  // The row's text ticks it too, once.
  await page.getByTestId("add-to-calendar-slots").getByText("Gym").click();
  await expect(page.getByRole("checkbox", { name: "Add Gym" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("checkbox", { name: "Add Gym" }).click();
  await toastSays(page, "Added 1 task on", () => page.getByTestId("add-to-calendar-confirm").click());
  await expect.poll(added).toEqual(["Breakfast 7:00AM-8:00AM"]);

  // Opened again for the same day: Breakfast is already there.
  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await expect(page.getByTestId("add-to-calendar-slots")).toContainText("Already on this day");
  await expect(page.getByTestId("add-to-calendar-confirm")).toHaveText(/^Add 1 task to /);
  const toast = await holdToast(page);
  await page.getByTestId("add-to-calendar-confirm").click();
  await expect.poll(added).toEqual(["Breakfast 7:00AM-8:00AM", "Gym 9:00AM-10:00AM"]);

  // The newest toast (the one before may still be fading out).
  await page.getByTestId("delete-toast-undo").last().click();
  await toast.release();
  await expect.poll(added).toEqual(["Breakfast 7:00AM-8:00AM"]);
});

test("adding a schedule asks before merging a slot into a task that looks the same, and can stop asking", async ({ page }) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  const gymTask = {
    id: "task-gym", title: "go to the gym tmr", due_date: day, task_time: "", task_end_time: "", status: "todo",
    task_type: "one_time", recurrence: "none", priority_id: "priority-1", tags: [], parent_id: null,
    created_date: new Date().toISOString(), updated_date: new Date().toISOString(),
  };
  const api = await installMockBackend(page, { tasks: [gymTask], priorities: [defaultPriority], notes: [note({ id: "plan", title: "Plan" })] });
  const onDay = async () =>
    (await api.getState()).tasks.filter((t: any) => t.due_date === day).map((t: any) => `${t.title} ${t.task_time || "-"}-${t.task_end_time || "-"}`).sort();

  await page.goto("/Notes");
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await page.getByRole("textbox", { name: "What’s happening 9:00 AM – 10:00 AM" }).fill("Gym");
  await page.getByRole("textbox", { name: "What’s happening 12:00 PM – 1:00 PM" }).fill("Lunch");

  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await page.getByTestId("add-to-calendar-confirm").click();

  // The prompt: Gym looks like "go to the gym tmr"; merging is the default.
  const prompt = page.getByTestId("similar-prompt");
  await expect(prompt.getByTestId("similar-match")).toHaveCount(1);
  await expect(prompt.getByTestId("similar-match")).toContainText("looks like “go to the gym tmr” · no time");
  await expect(prompt.getByTestId("similar-match")).toContainText("“go to the gym tmr” moves to 9:00 AM – 10:00 AM; no new task.");
  await expect(page.getByTestId("similar-confirm")).toHaveText("Add 1 task · merge 1");
  const mergedToast = await holdToast(page);
  await page.getByTestId("similar-confirm").click();
  await expect.poll(onDay).toEqual(["Lunch 12:00PM-1:00PM", "go to the gym tmr 9:00AM-10:00AM"]);
  await page.getByTestId("delete-toast-undo").last().click();
  await mergedToast.release();
  await expect.poll(onDay).toEqual(["go to the gym tmr ---"]);

  // Again, with "Don't ask again": it says what will happen, and does it next time without asking.
  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await page.getByTestId("add-to-calendar-confirm").click();
  await page.getByRole("checkbox", { name: "Don’t ask again" }).click();
  await expect(page.getByTestId("dont-ask-note")).toContainText("merged without asking");
  const quietToast = await holdToast(page);
  await page.getByTestId("similar-confirm").click();
  await expect.poll(async () => ((await api.getState()) as any).scheduleSimilarTasks).toBe("merge");
  await page.getByTestId("delete-toast-undo").last().click();
  await quietToast.release();
  await expect.poll(onDay).toEqual(["go to the gym tmr ---"]);

  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await expect(page.getByTestId("add-to-calendar-confirm")).toHaveText(/^Add 1 task · merge 1 on /);
  await page.getByTestId("add-to-calendar-confirm").click();
  await expect(page.getByTestId("similar-prompt")).toHaveCount(0);
  await expect.poll(onDay).toEqual(["Lunch 12:00PM-1:00PM", "go to the gym tmr 9:00AM-10:00AM"]);

  // Back to asking, from the bottom of the panel.
  await page.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByTestId("similar-ask").click();
  await expect.poll(async () => ((await api.getState()) as any).scheduleSimilarTasks).toBe("ask");
});
