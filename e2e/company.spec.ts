import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * The climb, out in the rest of the app: the sun you can hold, the day
 * that opens on its sunrise, the climber and the dog on every page, the
 * dog that fetches something to do, and what turns each of them off.
 *
 * In New York on December 16 the sun rises at about 7:14 AM and sets at
 * about 4:30 PM.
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
const tasks = [
  task("slides", "Finish the slides", { task_time: "2:00PM", task_end_time: "3:30PM" }),
  task("plants", "Water the plants"),
  task("bank", "Call the bank", { priority_id: "high" }),
];
const at = (page: Page, time = "10:20", date = "2026-12-16") => page.clock.setFixedTime(new Date(`${date}T${time}:00-05:00`));
const still = (page: Page) => page.emulateMedia({ reducedMotion: "reduce" });
const html = (page: Page) => page.locator("html");
const statusOf = async (api: Awaited<ReturnType<typeof installMockBackend>>, id: string) =>
  (await api.getState()).tasks.find((t: { id: string }) => t.id === id)?.status;
const middle = async (page: Page, testId: string) => {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} is nowhere on the page`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test("hold the sun: the light and the theme go with it, it says what is on, and it runs back when let go", async ({ page }) => {
  await still(page);
  await at(page);
  await page.addInitScript(() => window.localStorage.setItem("appearance", "sun"));
  await installMockBackend(page, { tasks, priorities });
  await page.goto("/Home");
  const sun = page.getByTestId("hold-sun");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning");
  await expect(sun).toHaveAttribute("aria-valuetext", "10:20 AM. Free until 2:00 PM");
  await expect(html(page)).toHaveAttribute("data-sun", "up");
  await expect(html(page)).not.toHaveClass(/dark/);

  const from = await middle(page, "hold-sun");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 200, from.y - 10, { steps: 4 });
  await expect(page.getByTestId("sun-says")).toBeVisible();
  // As far as it goes, which is the evening.
  await page.mouse.move(1435, from.y + 60, { steps: 6 });
  await expect(html(page)).toHaveAttribute("data-sun", "down");
  await expect(html(page)).toHaveClass(/dark/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good evening");
  await page.mouse.up();
  await expect(page.getByTestId("sun-says")).toHaveCount(0);
  await expect(html(page)).toHaveAttribute("data-sun", "up");
  await expect(html(page)).not.toHaveClass(/dark/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning");

  // The same from the keyboard: a quarter of an hour, an hour, and Escape.
  await sun.focus();
  await page.keyboard.press("PageUp");
  await expect(sun).toHaveAttribute("aria-valuetext", /^11:15 AM\./);
  await page.keyboard.press("PageUp");
  await page.keyboard.press("PageUp");
  await page.keyboard.press("PageUp");
  await expect(sun).toHaveAttribute("aria-valuetext", "2:15 PM. Finish the slides");
  await page.keyboard.press("Escape");
  await expect(sun).toHaveAttribute("aria-valuetext", /^10:20 AM\./);
});

test("the sun on Today's day can be held too, and leaving the page lets it go", async ({ page }) => {
  await still(page);
  await at(page);
  await installMockBackend(page, { tasks, priorities });
  await page.goto("/Today");
  const from = await middle(page, "hold-sun");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + 150, { steps: 5 });
  await expect(page.getByTestId("hold-sun")).not.toHaveAttribute("aria-valuetext", /^10:20 AM/);
  await page.mouse.move(from.x, 895, { steps: 5 });
  await expect(html(page)).toHaveAttribute("data-sun", "down");
  await page.mouse.up();
  await expect(html(page)).toHaveAttribute("data-sun", "up");
  // Nothing on the day itself was opened or moved.
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByTestId("hold-sun").focus();
  for (let i = 0; i < 8; i += 1) await page.keyboard.press("PageUp");
  await expect(html(page)).toHaveAttribute("data-sun", "down");
  await page.getByTestId("top-nav").getByRole("link", { name: "Notes" }).click();
  await expect(html(page)).toHaveAttribute("data-sun", "up");
});

test("the first page of a day opens on the sunrise, once, and the page is ready under it", async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as any).__suns = seen;
    new MutationObserver(() => {
      const now = document.documentElement?.dataset.sun;
      if (now && seen[seen.length - 1] !== now) seen.push(now);
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-sun"] });
  });
  const suns = () => page.evaluate(() => (window as any).__suns as string[]);
  await at(page);
  await installMockBackend(page, { tasks, priorities });
  await page.goto("/Home");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning");
  await expect.poll(async () => (await suns()).slice(-2)).toEqual(["down", "up"]);
  await expect(page.getByTestId("sun-says")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning");
  await expect(page.getByTestId("hold-sun")).toBeVisible();
  expect(await suns()).toEqual(["up"]);

  await at(page, "09:00", "2026-12-17");
  await page.reload();
  await expect.poll(async () => (await suns()).slice(-2)).toEqual(["down", "up"]);
});

test("ask the dog: it brings what matters most, with why, and it can be done, sent back or put away", async ({ page }) => {
  await still(page);
  await at(page);
  const api = await installMockBackend(page, { tasks, priorities });
  await page.goto("/Notes");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Notes");
  await page.keyboard.press("f");
  const dog = page.getByTestId("fetch");
  await expect(page.getByTestId("fetch-title")).toHaveText("Call the bank");
  await expect(page.getByTestId("fetch-why")).toHaveText("It's for today, and it's marked High.");
  await expect(dog).toBeFocused();

  await dog.getByRole("button", { name: "Another" }).click();
  await expect(page.getByTestId("fetch-title")).toHaveText("Water the plants");
  await dog.getByRole("button", { name: "Another" }).click();
  await expect(page.getByTestId("fetch-title")).toHaveText("Finish the slides");
  await expect(page.getByTestId("fetch-why")).toHaveText("It isn't until 2:00 PM, but it could be done early.");
  await dog.getByRole("button", { name: "Another" }).click();
  await expect(dog).toContainText("That's everything there is.");
  await dog.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByTestId("fetch-title")).toHaveText("Call the bank");

  await page.getByTestId("fetch-done").click();
  await expect.poll(() => statusOf(api, "bank")).toBe("done");
  await expect(dog).toContainText("Good. That one's done.");
  await dog.getByRole("button", { name: "What's next?" }).click();
  await expect(page.getByTestId("fetch-title")).toHaveText("Water the plants");

  // Its name opens it, and closing that leaves the dog where it was.
  await page.getByTestId("fetch-title").click();
  await expect(page.getByTestId("task-form-title")).toHaveValue("Water the plants");
  await page.getByTestId("task-form-cancel").click();
  await expect(page.getByTestId("task-form-title")).toHaveCount(0);
  await expect(dog).toBeVisible();
  await dog.focus();
  await page.keyboard.press("Escape");
  await expect(dog).toHaveCount(0);

  await page.keyboard.press("f");
  await dog.getByRole("button", { name: "Do it now" }).click();
  await expect(page).toHaveURL(/\/Mountain\?climb=plants/);
  await expect(dog).toHaveCount(0);
});

test("the climber walks Today's list, and pressing the dog on the page sends it off", async ({ page }) => {
  await still(page);
  await at(page);
  await installMockBackend(page, { tasks, priorities });
  await page.goto("/Today");
  const company = page.getByTestId("company").filter({ visible: true });
  await expect(company).toHaveAttribute("data-doing", "trail");
  const dog = company.getByTestId("dog");
  const start = (await dog.boundingBox())?.x ?? 0;
  await page.getByTestId("task-card-plants").getByRole("checkbox").first().click();
  await expect.poll(async () => (await dog.boundingBox())?.x ?? 0).toBeGreaterThan(start + 60);

  await dog.click();
  await expect(page.getByTestId("fetch-title")).toHaveText("Call the bank");
  await page.getByTestId("fetch").getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("fetch")).toHaveCount(0);
});

test("the climber and the dog are your own: colors and a name, kept on this device", async ({ page }) => {
  await still(page);
  await at(page);
  await installMockBackend(page, { tasks, priorities });
  await page.goto("/Settings");
  await page.getByRole("button", { name: /^Appearance/ }).first().click();
  const unfold = () => page.getByRole("button", { name: "The climber and the dog" }).click();
  await unfold();
  await expect(page.getByTestId("look-preview").getByTestId("company")).toHaveAttribute("data-doing", "show");
  const jackets = page.getByRole("radiogroup", { name: "Jacket" });
  await expect(jackets.getByRole("radio", { checked: true })).toHaveCount(1);
  const lake = jackets.getByRole("radio", { name: "Lake" });
  await lake.click();
  await expect(lake).toBeChecked();
  await page.getByLabel("The dog's name").fill("Biscuit");

  await page.reload();
  await page.getByRole("button", { name: /^Appearance/ }).first().click();
  await unfold();
  await expect(lake).toBeChecked();
  await expect(page.getByLabel("The dog's name")).toHaveValue("Biscuit");
  await page.goto("/Home");
  await page.getByRole("button", { name: "Ask Biscuit what to do next" }).first().click();
  await expect(page.getByRole("dialog", { name: "Biscuit brought something" })).toBeVisible();

  await page.goto("/Settings");
  await page.getByRole("button", { name: /^Appearance/ }).first().click();
  await unfold();
  await page.getByRole("button", { name: "Change back" }).click();
  await expect(lake).not.toBeChecked();
  await expect(page.getByLabel("The dog's name")).toHaveValue("");
});

test("each can be turned off: the climb takes the two of them along, the weather its snow", async ({ page }) => {
  await at(page);
  await installMockBackend(page, { tasks, priorities });
  await page.goto("/Home");
  await expect(page.getByTestId("company").first()).toBeAttached();
  await expect(page.getByTestId("air")).toBeAttached();
  await page.goto("/Settings");
  await page.getByRole("button", { name: /^Appearance/ }).first().click();
  await page.getByRole("switch", { name: "Weather and seasons" }).click();
  await expect(page.getByTestId("air")).toHaveCount(0);
  await page.getByRole("switch", { name: "Show the climb" }).click();
  await expect(page.getByTestId("company")).toHaveCount(0);
  await expect(page.getByTestId("look-preview")).toHaveCount(0);
  await page.getByTestId("top-nav").getByRole("link", { name: "Home" }).click();
  await expect(page.getByTestId("hold-sun")).toBeVisible();
  await expect(page.getByTestId("company")).toHaveCount(0);
  await page.keyboard.press("f");
  await expect(page.getByTestId("fetch")).toHaveCount(0);
});

test("phone: the dog comes up above the tab bar, and nothing is wider than the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await at(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await installMockBackend(page, { tasks, priorities });
  for (const path of ["/Home", "/Today", "/Calendar", "/Active", "/Groupings", "/Completed", "/Notes", "/Settings", "/RecentlyDeleted"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(390);
  }
  await page.goto("/Home");
  await page.getByTestId("dog").filter({ visible: true }).first().click();
  await expect(page.getByTestId("fetch-title")).toHaveText("Call the bank");
  const card = await page.getByTestId("fetch").boundingBox();
  await expect.poll(async () => { const box = await page.getByTestId("fetch").boundingBox(); return box ? Math.round(box.y + box.height) : 0; }).toBeLessThanOrEqual(844 - 60);
  expect(card?.width).toBe(390);
  await page.getByRole("button", { name: "Do it now" }).click();
  await expect(page).toHaveURL(/climb=bank/);
  expect(errors).toEqual([]);
});
