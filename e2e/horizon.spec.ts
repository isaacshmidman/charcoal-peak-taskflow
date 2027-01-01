import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * The parts of the landscape that do something: search as a night sky,
 * More as hills on a phone, the task form's hills there, what was left
 * behind, Recently deleted in its mist, and the year as mountains.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1440, height: 900 } });

const priority = { id: "p", name: "Medium", order: 1, color: "slate" };
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: "", ...extra,
});
const note = (id: string, title: string, text: string) => ({
  id, title, content_text: text, content_json: "", schedule_json: "", pinned: false, tags: [], priority_id: "",
  created_date: "2026-12-15T10:00:00.000Z", updated_date: "2026-12-15T10:00:00.000Z",
});
const now = (page: Page) => page.clock.setFixedTime(new Date("2026-12-16T10:20:00-05:00"));
const PHONE = { width: 390, height: 844 };

test("search looks through tasks and notes, says how late, and Close or the empty sky closes it", async ({ page }) => {
  await now(page);
  await installMockBackend(page, {
    tasks: [task("a", "Send the invoice", { due_date: "2026-12-14" })],
    notes: [note("n", "Trip ideas", "Ask about the invitation")],
    priorities: [priority],
  });
  await page.goto("/Active");
  await expect(page.getByTestId("task-card-a")).toBeVisible();
  const search = page.getByTestId("command-palette");

  await page.keyboard.press("Control+k");
  await expect(page.getByTestId("command-palette-input")).toBeFocused();
  await page.keyboard.type("inv");
  await expect(search.getByRole("button", { name: /Send the invoice/ })).toContainText("2 days late");
  await search.getByRole("button", { name: /Trip ideas/ }).click();
  await expect(page).toHaveURL(/\/Notes\?note=n/);

  await page.keyboard.press("Control+k");
  await search.getByRole("button", { name: "Close" }).click();
  await expect(search).toHaveCount(0);

  await page.keyboard.press("Control+k");
  await expect(search).toBeVisible();
  await page.mouse.click(120, 400); // the empty sky beside what was found
  await expect(search).toHaveCount(0);
});

test("phone: More has search and every other place, and the form's hills set the day", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await now(page);
  const api = await installMockBackend(page, { tasks: [task("a", "Send the invoice", { tags: ["work"] })], priorities: [priority] });
  await page.goto("/Today");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Search everything" }).click();
  await expect(page.getByTestId("command-palette-input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("command-palette")).toHaveCount(0);

  await page.getByRole("button", { name: "New task" }).click();
  await page.getByTestId("task-form-title").fill("Pack");
  const hills = page.getByTestId("when-band");
  await expect(hills.getByRole("button", { name: /^Today/ })).toHaveAttribute("aria-pressed", "true");
  await hills.getByRole("button", { name: /^Sat/ }).click();
  await expect(page.getByTestId("task-form-date-trigger")).toHaveText("Sat, Dec 19");
  await page.getByTestId("task-form-submit").click();
  await expect.poll(async () => (await api.getState()).tasks.find((t) => t.title === "Pack")?.due_date).toBe("2026-12-19");
});

test("what was left behind comes along to today, only the ones still ticked", async ({ page }) => {
  await now(page);
  const api = await installMockBackend(page, {
    tasks: [task("a", "Send the invoice", { due_date: "2026-12-14" }), task("b", "Return the books", { due_date: "2026-12-15" })],
    priorities: [priority],
  });
  await page.goto("/Today");
  await expect(page.getByTestId("task-card-a")).toBeVisible();
  await page.keyboard.press("v");
  const dialog = page.getByTestId("overdue-dialog");
  await expect(dialog).toContainText("From Monday, 2 days late");
  await dialog.getByText("Return the books").click();
  await dialog.getByRole("button", { name: "Bring 1 to today" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await api.getState()).tasks.map((t) => t.due_date).sort()).toEqual(["2026-12-15", "2026-12-16"]);
});

test("Recently deleted: a hill for each day left, and restoring takes a thing out of the mist", async ({ page }) => {
  await now(page);
  const gone = (id: string, title: string, day: string) => ({
    ...task(id, title), task_id: `was-${id}`, was_completed: false, subtasks: [],
    deleted_at: `2026-12-${day}T15:00:00.000Z`, expires_at: `2026-12-${Number(day) + 7}T16:00:00.000Z`,
  });
  const api = await installMockBackend(page, { tasks: [], deletedTasks: [gone("x", "Old plan", "11"), gone("y", "New plan", "15")], priorities: [priority] });
  // From Settings and back again, to the list where it was.
  await page.setViewportSize(PHONE);
  await page.goto("/Settings");
  const row = page.getByRole("button", { name: /^Recently deleted/ });
  await row.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => window.scrollY);
  await row.click();
  await expect(page).toHaveURL(/\/RecentlyDeleted$/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const hills = page.locator('[data-testid^="mist-"]');
  await expect(hills).toHaveCount(2);
  await expect(hills.first()).toContainText("2 days left");
  await expect(hills.first()).toContainText("Old plan");
  await expect(hills.last()).toContainText("6 days left");

  await hills.first().getByRole("button", { name: "Restore" }).click();
  await expect(hills).toHaveCount(1);
  await expect.poll(async () => (await api.getState()).tasks.map((t) => t.title)).toEqual(["Old plan"]);

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/Settings$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);
});

test("the year: a peak for each month something was finished in, and a day opens", async ({ page }) => {
  await now(page);
  await page.addInitScript(() => window.localStorage.setItem("defaultCalendarView", "year"));
  await installMockBackend(page, {
    tasks: [
      task("a", "One", { status: "done", completed_at: "2026-10-05T15:00:00.000Z" }),
      task("b", "Two", { status: "done", completed_at: "2026-10-06T15:00:00.000Z" }),
      task("c", "Three", { status: "done", completed_at: "2026-11-06T15:00:00.000Z" }),
    ],
    priorities: [priority],
  });
  await page.goto("/Calendar");
  await expect(page.getByText("October was the highest: 2.")).toBeVisible();
  await expect(page.getByTestId("year-range").locator("path")).not.toHaveCount(0);
  await page.getByRole("button", { name: "Monday, October 5, something finished" }).click();
  await expect(page.getByTestId("calendar-range")).toHaveText("Monday, October 5");
  // A step deeper: Back returns to the year.
  await page.goBack();
  await expect(page.getByTestId("year-range")).toBeVisible();
});

test("the week: the ground shows the first of a full day, says how many more, and opens up", async ({ page }) => {
  await now(page);
  await page.addInitScript(() => window.localStorage.setItem("defaultCalendarView", "week"));
  await installMockBackend(page, { tasks: Array.from({ length: 6 }, (_, i) => task(`t${i}`, `Errand ${i}`)), priorities: [priority] });
  await page.goto("/Calendar");
  const today = page.getByTestId("calendar-allday-2026-12-16");
  await expect(today.getByText(/^Errand/)).toHaveCount(2);
  // Written on the hill, not under it.
  const more = today.getByRole("button", { name: "4 more" });
  const box = (await more.boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent, [box.x + 12, box.y + 10])).toBe("4 more");
  await more.click();
  await expect(today.getByText(/^Errand/)).toHaveCount(6);
  await page.getByRole("button", { name: "Collapse all-day" }).click();
  await expect(today.getByText(/^Errand/)).toHaveCount(2);
});
