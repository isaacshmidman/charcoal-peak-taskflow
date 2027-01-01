import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * The map: that it unfolds over any page from the keyboard, the navigation
 * and the phone's More, that everything is on it, that pressing a place
 * goes there, and that it folds away again without moving you.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1440, height: 900 } });

const priorities = [{ id: "p", name: "Medium", order: 2, color: "slate" }];
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: "", ...extra,
});
const tasks = [
  task("a", "Send the invoice", { tags: ["work"] }),
  task("b", "Chase the last one", { tags: ["work"], due_date: "2026-12-11" }),
  task("c", "Sweep the path", { tags: ["garden"], status: "done", completed_at: "2026-12-10T12:00:00.000Z" }),
  task("d", "Pack the kitchen", { tags: ["Move house"], due_date: "" }),
];
const savedTags = [
  { id: "1", name: "work", created_date: "2026-01-01T00:00:00Z" },
  { id: "2", name: "Move house", created_date: "2026-02-01T00:00:00Z", expedition_json: JSON.stringify({ v: 1, by: "2026-12-30", started: "2026-12-01", reached: "" }) },
];
const now = (page: Page) => page.clock.setSystemTime(new Date("2026-12-16T10:20:00-05:00"));
const places = (page: Page) => page.getByTestId("trail-map").getByRole("list", { name: "Places" });

test("u unfolds it over the page, with every place and tag on it, and folds it again", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await now(page);
  await installMockBackend(page, { tasks, priorities, savedTags });
  await page.goto("/Calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await page.keyboard.press("u");
  await expect(page.getByRole("dialog", { name: "The map" })).toHaveAttribute("data-phase", "open", { timeout: 20_000 });
  for (const name of ["Home, base camp", "Today, 2 to go", "Calendar, the bridge", "Notes, the hut by the lake", "Settings, your pack", "Recently deleted, the crevasse", "work, 2 to do, 1 late", "garden, all 1 done", "Move house, 0 of 1 steps", "Unclimbed, plan an expedition"]) {
    await expect(places(page).getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(places(page).getByRole("link", { name: /^Calendar/ })).toHaveAttribute("aria-current", "page");
  // Its keys are its own while it is open: this doesn't open a task form underneath.
  await page.keyboard.press("f");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("u");
  await expect(page.getByTestId("trail-map")).toHaveCount(0);
  await expect(page).toHaveURL(/\/Calendar$/);

  // The letters that follow g lead to the same places from the map, and each name shows its letter.
  await page.keyboard.press("u");
  await expect(places(page).getByRole("link", { name: /^Notes/ })).toHaveAttribute("aria-keyshortcuts", "n");
  await page.keyboard.press("n");
  await expect(page).toHaveURL(/\/Notes/, { timeout: 15_000 });
  await expect(page.getByTestId("trail-map")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("pressing a place walks there and puts the map away", async ({ page }) => {
  await now(page);
  await installMockBackend(page, { tasks, priorities, savedTags, notes: [] });
  await page.goto("/Home");
  await page.getByRole("button", { name: "Unfold the map" }).click();
  await places(page).getByRole("link", { name: /^work/ }).click();
  await expect(page).toHaveURL(/\/Active\?tag=work$/, { timeout: 15_000 });
  await expect(page.getByTestId("trail-map")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "work" })).toBeVisible();

  // And from there to the expedition, by keyboard.
  await page.keyboard.press("u");
  await places(page).getByRole("link", { name: /^Move house/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "The way up Move house" }).getByRole("listitem")).toHaveCount(1, { timeout: 15_000 });
});

test("with less motion it is simply there, and so are you", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await now(page);
  await installMockBackend(page, { tasks, priorities, savedTags });
  await page.goto("/Home");
  await expect(page.getByTestId("home-lead")).toContainText("today");
  await page.keyboard.press("u");
  await places(page).getByRole("link", { name: /^Settings/ }).click();
  await expect(page).toHaveURL(/\/Settings$/);
  await expect(page.getByTestId("trail-map")).toHaveCount(0);
});

test("what is turned off in Settings isn't on it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await now(page);
  await page.addInitScript(() => { localStorage.setItem("climbHidden", "true"); localStorage.setItem("hiddenViews", JSON.stringify(["/Notes", "/Completed"])); });
  await installMockBackend(page, { tasks, priorities, savedTags });
  await page.goto("/Home");
  await expect(page.getByTestId("home-lead")).toContainText("today");
  await page.keyboard.press("u");
  await expect(places(page).getByRole("link", { name: /^Home/ })).toBeVisible();
  for (const name of [/^Notes/, /^Completed/, /^Evening camp/, /^Expeditions/, /^Your range/, /^Unclimbed/]) await expect(places(page).getByRole("link", { name })).toHaveCount(0);
  // An expedition is an ordinary tag to someone with the climb turned off.
  await expect(places(page).getByRole("link", { name: "Move house, 1 to do", exact: true })).toHaveAttribute("href", "/Active?tag=Move%20house");
});

test("phone: it is in More, opens where you are, and scrolls to the rest", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await now(page);
  await installMockBackend(page, { tasks, priorities, savedTags });
  await page.goto("/Today");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Unfold the map" }).click();
  await expect(page.getByTestId("trail-map")).toHaveAttribute("data-phase", "open", { timeout: 20_000 });
  await expect(places(page).getByRole("link", { name: /^Today/ })).toBeInViewport();
  await places(page).getByRole("link", { name: /^garden/ }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Fold the map" }).click();
  await expect(page.getByTestId("trail-map")).toHaveCount(0);
  await expect(page).toHaveURL(/\/Today$/);
});
