import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";
import { wednesday, week } from "./utils/mountainData";

/**
 * The design from before the mountain (src/earlier), chosen in Settings →
 * Appearance: the way there and back, that every page of it opens on the
 * same tasks, and that the mountain is nowhere in it.
 */

// Back on the mountain, its places are read as the plain list (as in mountain.spec.ts).
test.use({
  timezoneId: "America/New_York",
  viewport: { width: 1280, height: 800 },
  launchOptions: { args: ["--disable-3d-apis"] },
});

const choose = async (page: Page, name: string) => {
  await page.goto("/Settings");
  await page.getByRole("button", { name: /Appearance/ }).first().click();
  await page.getByRole("combobox", { name: "Design" }).click();
  await page.getByRole("option", { name }).click();
};
const inEarlier = (page: Page) => page.addInitScript(() => {
  if (!sessionStorage.getItem("began")) localStorage.setItem("design", "earlier");
  sessionStorage.setItem("began", "yes");
});
const card = (page: Page, title: string) => page.locator(`[data-testid^="task-card-"][data-task-title="${title}"]`);

test("there and back, from the same setting, with what was done in between", async ({ page }) => {
  await wednesday(page);
  await installMockBackend(page, { ...week, gettingAround: "mountain" });
  await choose(page, "Before the mountain");
  // The page it opens on is a place that design has.
  await expect(page).toHaveURL(/\/Home$/);
  await expect(page.getByRole("complementary").getByRole("link", { name: /^Today/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "The mountain" })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("Hanken Grotesk");

  await page.goto("/Today");
  await card(page, "Send the invoice").getByRole("checkbox").first().click();
  await expect(card(page, "Send the invoice")).toHaveCount(0);

  await choose(page, "With the mountain");
  await expect(page).toHaveURL(/\/Mountain$/);
  await expect(page.getByRole("list", { name: "Places" }).getByRole("link", { name: /^Today First, Chase the last one/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("Jost");
});

test("every page of it opens, and a link to the mountain goes to the start page", async ({ page }) => {
  const broken: string[] = [];
  page.on("pageerror", (error) => broken.push(error.message));
  await wednesday(page);
  await inEarlier(page);
  await installMockBackend(page, week);
  for (const [path, shows] of [
    ["/Home", page.getByRole("heading", { name: "Home", exact: true })],
    ["/Today", card(page, "Chase the last one")],
    ["/Active", card(page, "Pack the kitchen")],
    ["/Groupings", page.getByText("Pack the kitchen").first()],
    ["/Completed", page.getByText("Sweep the path").first()],
    ["/Calendar", page.getByText("Pack the kitchen").first()],
    ["/Notes", page.getByText("Books to find").first()],
    ["/RecentlyDeleted", page.getByRole("heading", { name: "Recently deleted" })],
  ] as const) {
    await page.goto(path);
    await expect(shows, path).toBeVisible();
  }
  for (const path of ["/Mountain", "/Climb", "/Expeditions"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/Home$/);
  }
  expect(broken).toEqual([]);
});

test("a task can be added in it", async ({ page }) => {
  await wednesday(page);
  await inEarlier(page);
  const backend = await installMockBackend(page, week);
  await page.goto("/Today");
  await page.getByRole("button", { name: "New task" }).first().click();
  await page.getByTestId("task-form-title").fill("Return the books");
  await page.getByTestId("task-form-submit").click();
  await expect.poll(async () => (await backend.getState()).tasks.map((task) => task.title)).toContain("Return the books");
});

test("on a phone it has its own tabs, and the way back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await wednesday(page);
  await inEarlier(page);
  await installMockBackend(page, { ...week, gettingAround: "mountain" });
  await page.goto("/");
  await expect(page).toHaveURL(/\/Home$/);
  await expect(page.getByRole("link", { name: "Today" }).last()).toBeVisible();
  await choose(page, "With the mountain");
  await expect(page).toHaveURL(/\/Mountain$/);
});

for (const design of ["mountain", "earlier"]) {
  test(`the offline worker is registered (${design})`, async ({ page }) => {
    if (design === "earlier") await inEarlier(page);
    await installMockBackend(page, week);
    await page.goto("/Home");
    // The app starts after main.jsx has chosen a design, which can be after the page has loaded.
    await expect.poll(() => page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration()))).toBe(true);
  });
}
