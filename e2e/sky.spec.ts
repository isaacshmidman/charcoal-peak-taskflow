import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * The sky follows the real sun of the person's time zone, and the pages
 * that show a day as a picture stay useful: Today's day beside its list,
 * tasks that run past midnight, and the task form's hills.
 *
 * The clock is held still so sunrise and sunset are known: in New York on
 * December 16 the sun rises at about 7:14 AM and sets at about 4:30 PM.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1440, height: 900 } });

const priority = { id: "p", name: "Medium", order: 1, color: "slate" };
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: "", ...extra,
});
const at = (page: Page, time: string, date = "2026-12-16") => page.clock.setFixedTime(new Date(`${date}T${time}:00-05:00`));
const sky = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--sky-top").trim());

test("the sun is a moon once it has set where the person is, and the sky changes with the hour", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [priority] });
  const scenery = page.getByTestId("scenery");

  await at(page, "12:00");
  await page.goto("/Active");
  await expect(scenery.getByTestId("sky-sun")).toBeVisible();
  const noon = await sky(page);

  // Four minutes before sunset it is still the sun; half an hour later it isn't.
  await at(page, "16:26");
  await page.reload();
  await expect(scenery.getByTestId("sky-sun")).toBeVisible();
  const dusk = await sky(page);
  await at(page, "17:00");
  await page.reload();
  await expect(scenery.getByTestId("sky-moon")).toBeVisible();
  await expect(scenery.getByTestId("sky-sun")).toHaveCount(0);
  expect(new Set([noon, dusk, await sky(page)]).size).toBe(3);

  // The same hour of the clock in June is broad day.
  await page.clock.setFixedTime(new Date("2026-06-16T17:00:00-04:00"));
  await page.reload();
  await expect(scenery.getByTestId("sky-sun")).toBeVisible();
});

test("With the day: light while the sun is up, dark once it has set, from the first paint", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [priority] });
  await at(page, "10:00");
  await page.goto("/Settings");
  await page.getByRole("button", { name: /^Appearance/ }).click();
  await page.getByRole("button", { name: "With the day theme" }).click();
  await expect(page.getByRole("button", { name: "With the day theme" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Today it rises at about 7:14 AM and sets at about 4:30 PM.")).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  await at(page, "20:00");
  // Before any of the app has run, so there is no flash of the wrong one.
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Appearance");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await at(page, "10:00", "2026-12-17");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Appearance");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("Today has its day beside the list, and what's left from before comes to today in one press, with a way back", async ({ page }) => {
  const api = await installMockBackend(page, {
    tasks: [
      task("slides", "Finish the slides", { task_time: "2:00PM", task_end_time: "3:30PM" }),
      task("plants", "Water the plants"),
      task("late-1", "Send the invoice", { due_date: "2026-12-14" }),
      task("late-2", "Return the books", { due_date: "2026-12-15" }),
    ],
    priorities: [priority],
  });
  await at(page, "10:20");
  await page.goto("/Today");

  // Only what has a time is on the day; pressing it opens it.
  const day = page.getByTestId("day-column");
  await expect(day.getByTestId("day-row-slides")).toContainText("Finish the slides");
  await expect(day.getByText("Water the plants")).toHaveCount(0);
  await expect(day.getByTestId("day-now")).toBeVisible();
  await day.getByTestId("day-row-slides").click();
  await expect(page.getByTestId("task-form-title")).toHaveValue("Finish the slides");
  await page.getByTestId("task-form-cancel").click();

  await expect(page.getByTestId("still-here")).toContainText("Still with you 2");
  await page.getByRole("button", { name: "Bring all 2 to today" }).click();
  const dates = async () => (await api.getState()).tasks.filter((t: any) => t.id.startsWith("late")).map((t: any) => t.due_date);
  await expect.poll(dates).toEqual(["2026-12-16", "2026-12-16"]);
  await expect(page.getByTestId("still-here")).toHaveCount(0);
  await page.getByTestId("delete-toast-undo").click();
  await expect.poll(dates).toEqual(["2026-12-14", "2026-12-15"]);
  await expect(page.getByTestId("still-here")).toBeVisible();
});

test("a task that ends after midnight is on both days of the calendar", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [task("train", "Night train", { task_time: "11:00PM", task_end_time: "1:30AM" })],
    priorities: [priority],
  });
  await at(page, "10:20");
  await page.addInitScript(() => window.localStorage.setItem("defaultCalendarView", "week"));
  await page.goto("/Calendar");
  await expect(page.getByTestId("calendar-timed-2026-12-16").getByTestId("calendar-event-train")).toHaveCount(1);
  await expect(page.getByTestId("calendar-timed-2026-12-17").getByTestId("calendar-event-train-rest")).toHaveCount(1);
  await expect(page.getByTestId("calendar-timed-2026-12-18").locator('[data-testid^="calendar-event-"]')).toHaveCount(0);
});

test("the task form's hills and its Date row are one and the same date", async ({ page }) => {
  const api = await installMockBackend(page, { tasks: [], priorities: [priority] });
  await at(page, "10:20");
  await page.goto("/Today");
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByTestId("task-form-title").fill("Book the dentist");
  const hills = page.getByTestId("when-hills");
  const row = page.getByTestId("task-form-date-trigger");
  await expect(hills.getByRole("button", { name: /^Today/ })).toHaveAttribute("aria-pressed", "true");

  await hills.getByRole("button", { name: /^Saturday/ }).click();
  await expect(row).toHaveText("Sat, Dec 19");
  // A day further off than the hills have a place for.
  await hills.getByRole("button", { name: /^Another day/ }).click();
  await page.getByRole("gridcell", { name: "30", exact: true }).last().click();
  await expect(row).toHaveText("Wed, Dec 30");
  await expect(hills.getByRole("button", { name: /^Another day/ })).toContainText("Wed, Dec 30, in 14 days");
  // And the row moves the flag.
  await row.click();
  await page.locator("[data-radix-popper-content-wrapper]").getByRole("button", { name: /^Tomorrow/ }).click();
  await expect(hills.getByRole("button", { name: /^Tomorrow/ })).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("task-form-submit").click();
  await expect.poll(async () => (await api.getState()).tasks[0]?.due_date).toBe("2026-12-17");
});

test("late at night the moon's glow doesn't make Home wider than the window", async ({ page }) => {
  await installMockBackend(page, { tasks: [task("t", "Night train", { task_time: "10:00PM", task_end_time: "11:00PM" })], priorities: [priority] });
  await at(page, "23:20");
  for (const width of [390, 820, 1100]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/Home");
    await expect(page.getByTestId("day-arc").getByTestId("sky-moon")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});
