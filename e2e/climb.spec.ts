import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * The climb: today as a mountain. What is on it, that ticking a sign
 * finishes the real task and takes the climber up, the top of it, the
 * wall's clock, camp, the range, and the ways in from the rest of the app.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1440, height: 900 } });

const priorities = [
  { id: "high", name: "High", order: 1, color: "red" },
  { id: "p", name: "Medium", order: 2, color: "slate" },
];
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: "", ...extra,
});
const now = (page: Page) => page.clock.setFixedTime(new Date("2026-12-16T10:20:00-05:00"));
const today = [
  task("a", "Send the invoice"),
  task("b", "Finish the slides", { priority_id: "high", task_time: "2:00PM", task_end_time: "3:00PM" }),
];
const statusOf = async (api: Awaited<ReturnType<typeof installMockBackend>>, id: string) =>
  (await api.getState()).tasks.find((t: { id: string }) => t.id === id)?.status;

test("ticking the signs finishes the tasks and gets to the top", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await now(page);
  const api = await installMockBackend(page, { tasks: today, priorities });
  await page.goto("/Climb");
  const way = page.getByRole("list", { name: /^The way up / });
  await expect(way.getByRole("listitem")).toHaveCount(2);
  // The one with a time comes first: 60 m, 45 for its hour, half as much again for the top priority.
  await expect(way.getByRole("listitem").first()).toContainText("160 m, 2:00PM");
  await expect(page.getByText("0 m of 220 m, 2 to go")).toBeVisible();

  await page.getByRole("checkbox", { name: "Finish Finish the slides" }).click();
  await expect(page.getByTestId("metres-burst")).toContainText("+160 m");
  await expect(page.getByText("160 m of 220 m, 1 to go")).toBeVisible();
  expect(await statusOf(api, "b")).toBe("done");

  await page.getByRole("checkbox", { name: "Finish Send the invoice" }).click();
  await expect(page.getByText("You're at the top. 220 m, all of it climbed.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Make camp" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("with less motion the climber is simply there, and a sign opens its task", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await now(page);
  await installMockBackend(page, { tasks: today, priorities });
  await page.goto("/Climb");
  await page.getByRole("button", { name: /^Send the invoice/ }).focus();
  await page.getByRole("checkbox", { name: "Finish Finish the slides" }).click();
  await expect(page.getByText("160 m of 220 m, 1 to go")).toBeVisible();
  await page.getByRole("button", { name: /^Send the invoice/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByPlaceholder(/./).first()).toHaveValue("Send the invoice");
});

test("a rest day has a fire, and a way to add something", async ({ page }) => {
  await now(page);
  await installMockBackend(page, { tasks: [], priorities });
  await page.goto("/Climb");
  await expect(page.getByRole("heading", { name: "Rest day" })).toBeVisible();
  await page.getByRole("button", { name: "Add something to climb" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("on the wall: the clock runs, rests, follows you around, and finishing goes back to the mountain", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-16T10:20:00-05:00") });
  const api = await installMockBackend(page, {
    tasks: [...today, task("part", "Draw the chart", { parent_id: "b", due_date: "" })],
    priorities,
  });
  await page.goto("/Climb");
  await page.getByRole("button", { name: "Climb it now" }).click();
  await expect(page).toHaveURL(/view=wall&task=b/);
  // One task and nothing else: the navigation steps aside.
  await expect(page.getByTestId("top-nav")).toHaveCount(0);
  await page.getByRole("button", { name: /Full pitch/ }).click();
  const clock = page.getByTestId("wall-clock");
  await expect(clock).toHaveText(/^2[45]:/);
  await page.clock.fastForward("10:00");
  await expect(clock).toHaveText(/^1[45]:/);

  await page.getByRole("checkbox", { name: "Draw the chart" }).click();
  await expect.poll(() => statusOf(api, "part")).toBe("done");

  await page.getByRole("button", { name: "Rest", exact: true }).click();
  const rested = await clock.textContent();
  await page.clock.fastForward("05:00");
  await expect(clock).toHaveText(String(rested));
  await page.getByRole("button", { name: "Climb on" }).click();

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("nav-climb")).toHaveAccessibleName("On the wall: Finish the slides");
  await page.getByTestId("nav-climb").click();
  await page.clock.fastForward("20:00");
  await expect(page.getByText("That's your time. Finished, or a bit more?")).toBeVisible();
  await page.getByRole("button", { name: "It's done" }).click();
  await expect(page).toHaveURL(/\/Climb$/);
  await expect.poll(() => statusOf(api, "b")).toBe("done");
  await expect(page.getByTestId("nav-climb")).toHaveAccessibleName(/^The climb\. /);
});

test("camp: what is left goes to tomorrow, the bag is packed, and the day gets its line", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await now(page);
  const api = await installMockBackend(page, {
    tasks: [...today, task("d", "Call the bank", { status: "done", completed_at: "2026-12-16T14:00:00.000Z" })],
    notes: [], priorities,
  });
  await page.goto("/Climb?view=camp");
  await expect(page.getByRole("list", { name: "Done today" })).toContainText("Call the bank");
  await page.getByRole("button", { name: "Move Send the invoice to tomorrow" }).click();
  await expect(page.getByRole("region", { name: "Tomorrow's bag" })).toContainText("Send the invoice");
  await page.getByRole("button", { name: "Take the date off Finish the slides" }).click();
  await expect(page.getByRole("region", { name: "Still open" })).toHaveCount(0);
  await page.getByLabel("Something for tomorrow").fill("Buy bread");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Tomorrow's bag" })).toContainText("Buy bread");

  await page.getByRole("textbox", { name: "One line about today" }).fill("Slow, but good.");
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(page.getByText("Written down in your note “Climbing log”.")).toBeVisible();

  const { tasks, notes } = await api.getState();
  const due = (id: string) => tasks.find((t: { id: string }) => t.id === id)?.due_date;
  expect([due("a"), due("b") || ""]).toEqual(["2026-12-17", ""]);
  expect(tasks.find((t: { title: string }) => t.title === "Buy bread")?.due_date).toBe("2026-12-17");
  expect(notes[0]).toMatchObject({ title: "Climbing log" });
  expect(notes[0].content_text).toContain("Slow, but good.");

  await page.getByRole("button", { name: "Put out the fire" }).click();
  await expect(page.getByRole("heading", { name: "Good night" })).toBeVisible();
});

test("camp: tomorrow's hours go on a card, which is a note, and the fire takes it and gives it back", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await now(page);
  const api = await installMockBackend(page, {
    tasks: [task("m", "Pack the van", { due_date: "2026-12-17" }), task("n", "Call the plumber", { due_date: "2026-12-17", task_time: "2:00PM" })],
    notes: [], priorities,
  });
  await page.goto("/Climb?view=camp");
  // Nothing is planned for anyone who doesn't ask for it.
  await expect(page.getByTestId("route-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Plan tomorrow's hours" }).click();
  const card = page.getByTestId("route-card");
  await expect(card.getByTestId("schedule-slot")).toHaveCount(10);
  const bag = card.getByRole("group", { name: "Write something from the bag on it" });
  await bag.getByRole("button", { name: "Pack the van" }).click();
  await bag.getByRole("button", { name: "Call the plumber" }).click();
  await expect(bag).toHaveCount(0);

  // The first free hour, and the hour it has a time in.
  const saved = async () => {
    const [note] = (await api.getState()).notes;
    const slots = JSON.parse(note?.schedule_json || "{}").slots || [];
    return [note?.title, ...slots.filter((slot: { text: string }) => slot.text).map((slot: { start: number; text: string }) => [slot.start / 60, slot.text])];
  };
  const whole = ["Plan for Thursday, December 17", [8, "Pack the van"], [14, "Call the plumber"]];
  await expect.poll(saved).toEqual(whole);

  await card.getByRole("button", { name: "Fold it up" }).click();
  await page.getByRole("button", { name: /^Tomorrow's hours/ }).click();
  await card.getByRole("button", { name: "Throw it in the fire" }).click();
  await expect(page.getByRole("button", { name: "Plan tomorrow's hours" })).toBeVisible();
  await expect.poll(async () => (await api.getState()).notes.length).toBe(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card.getByTestId("schedule-slot")).toHaveCount(10);
  await expect.poll(saved).toEqual(whole);

  await card.getByRole("link", { name: "Open it in your notes" }).click();
  await expect(page.getByTestId("note-title-input")).toHaveValue("Plan for Thursday, December 17");
});

test("the range adds up everything finished, and a day opens to what was done on it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await now(page);
  const done = (id: string, title: string, day: number) => task(id, title, { status: "done", completed_at: `2026-12-${day}T15:00:00.000Z` });
  await installMockBackend(page, { tasks: [done("x", "Fix the bike", 12), done("y", "Book the train", 14), done("z", "Water the plants", 14)], priorities });
  await page.goto("/Climb?view=range");
  await expect(page.getByRole("heading", { name: "180 m", exact: true })).toBeVisible();
  await expect(page.getByText("3 things finished on 2 days")).toBeVisible();
  await expect(page.getByText(/1,101 m to the top of Vesuvius/)).toBeVisible();
  const days = page.getByRole("region", { name: "Your days" });
  await expect(days).toContainText("Book the train");
  await days.getByRole("button", { name: /^December 12/ }).click();
  await expect(days).toContainText("Fix the bike");
});

test("everywhere else: metres rise from what was ticked, the top has a banner, and Settings can turn it off", async ({ page }) => {
  await now(page);
  await installMockBackend(page, { tasks: [task("a", "Send the invoice")], priorities });
  await page.goto("/Today");
  await expect(page.getByTestId("nav-climb")).toHaveAccessibleName(/0 m of 60 m up /);
  await page.getByTestId("task-card-a").getByRole("checkbox").first().click();
  await expect(page.getByTestId("metres-burst")).toContainText("+60 m");
  const banner = page.getByTestId("summit-banner");
  await expect(banner).toContainText("60 m, all of today done.");
  await banner.getByRole("link", { name: "See the view" }).click();
  await expect(page).toHaveURL(/\/Climb$/);

  await page.keyboard.press("g");
  await page.keyboard.press("s");
  await expect(page).toHaveURL(/\/Settings/);
  await page.getByRole("button", { name: /Appearance/ }).first().click();
  await page.getByRole("switch", { name: "Show the climb" }).click();
  await expect(page.getByTestId("nav-climb")).toHaveCount(0);
  await page.keyboard.press("g");
  await page.keyboard.press("m");
  await expect(page).not.toHaveURL(/\/Climb/);
});

test("phone: the climber stands on the tab bar, and the mountain fits the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await now(page);
  await installMockBackend(page, { tasks: today, priorities });
  await page.goto("/Notes");
  await page.getByTestId("tab-climb").click();
  await expect(page).toHaveURL(/\/Climb$/);
  await expect(page.getByTestId("tab-climb")).toHaveCount(0);
  const sign = page.getByRole("checkbox", { name: "Finish Finish the slides" });
  await expect(sign).toBeInViewport();
  await sign.click();
  await expect(page.getByText("160 m of 220 m, 1 to go")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
