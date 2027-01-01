import { expect, test, type Page } from "@playwright/test";
import { installMockBackend, type MockState } from "./utils/mockBackend";
import { wednesday, week } from "./utils/mountainData";

/**
 * The mountain drawn: the glass, standing on it, arranging it. There is no
 * graphics chip where these run, so the browser is told to draw in software
 * and the app to do it anyway; the window is small, and motion is off, to
 * keep that quick.
 */

test.use({
  timezoneId: "America/New_York",
  viewport: { width: 900, height: 600 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  contextOptions: { reducedMotion: "reduce" },
});
test.setTimeout(150_000);
const soon = expect.configure({ timeout: 30_000 });

async function climb(page: Page, state: MockState = {}, path = "/Mountain") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await wednesday(page);
  await page.addInitScript(() => { localStorage.setItem("mountainAnyway", "true"); localStorage.setItem("mountainLearned", "true"); });
  const backend = await installMockBackend(page, { ...week, gettingAround: "mountain", ...state });
  await page.goto(path);
  await expect(page.locator("[data-testid=world][data-ready]")).toBeVisible({ timeout: 90_000 });
  return { backend, errors };
}
const place = (page: Page, name: RegExp) => page.getByRole("list", { name: "Places" }).getByRole("link", { name });
const glance = (page: Page) => page.getByTestId("glance");

test("the glass settles on a place and shows what is there; pressing goes in, and the way back comes out beside it", async ({ page }) => {
  const { errors } = await climb(page);
  const box = await place(page, /^Today/).boundingBox();
  if (!box) throw new Error("Today isn't on the mountain");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 14, { steps: 3 });
  await soon(glance(page).getByRole("heading", { name: "Today" })).toBeVisible();
  await soon(glance(page)).toContainText("First, Chase the last one.");
  await page.mouse.down();
  await page.mouse.up();
  await soon(page).toHaveURL(/\/Today$/);
  await page.getByRole("link", { name: "The mountain" }).click();
  await soon(page).toHaveURL(/\/Mountain\?at=today$/);
  await soon(page.locator("[data-testid=world][data-ready]")).toBeVisible({ timeout: 90_000 });
  expect(errors).toEqual([]);
});

test("it works from the keyboard: along the places, into one, and round the week", async ({ page }) => {
  await climb(page);
  const days = page.getByRole("navigation", { name: "The week, round the mountain" });
  await soon(days.locator("[aria-current]")).toHaveAccessibleName("Today, 2 to do");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await soon(days.locator("[aria-current]")).toHaveAccessibleName("Friday, 1 to do");

  // Each place, as it is reached, is brought round and looked at.
  await place(page, /^Notes/).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await soon(glance(page).getByRole("heading", { name: "Notes" })).toBeVisible();
  await page.keyboard.press("Escape");
  await soon(glance(page)).toHaveCount(0);
  await place(page, /^Notes/).focus();
  await page.keyboard.press("Enter");
  await soon(page).toHaveURL(/\/Notes/);
});

test("standing on today, finishing a task lights its lantern and walks on to the next", async ({ page }) => {
  const { backend } = await climb(page);
  await page.keyboard.press("i");
  await soon(page.getByRole("button", { name: "Back up", exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Finish Chase the last one" }).click();
  await soon(page.getByRole("checkbox", { name: "Finish Send the invoice" })).toBeVisible();
  await soon.poll(async () => (await backend.getState()).tasks.find((t) => t.id === "b")?.status).toBe("done");
  // The paper map, unfolded there, walks you to somewhere else on it.
  await page.keyboard.press("u");
  await soon(page.getByRole("dialog", { name: "The map" })).toHaveAttribute("data-phase", "open");
  await page.getByTestId("trail-map").getByRole("link", { name: /^Notes/ }).click();
  await soon(page.getByRole("heading", { name: "Notes" })).toBeVisible();
  await soon(page).toHaveURL(/\/Mountain$/);
  await page.keyboard.press("Escape");
  await soon(page.getByRole("button", { name: "Stand on the mountain" })).toBeVisible();
});

test("a task is climbed on it: picked, on the clock, seen through the climber's eyes, and done", async ({ page }) => {
  const { backend, errors } = await climb(page);
  await page.getByRole("link", { name: "Pick something to climb" }).click();
  await page.getByTestId("climb-pick").getByRole("link", { name: /^Send the invoice/ }).click();
  await soon(page.getByTestId("climb-start")).toBeVisible();
  await page.getByRole("button", { name: /Full pitch/ }).click();
  await soon(page.getByTestId("wall-clock")).toBeVisible();
  await page.keyboard.press("i");
  await soon(page.getByRole("button", { name: "Through the climber's eyes" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "It's done" }).click();
  await soon(page.getByTestId("climbed")).toContainText("Climbed.");
  await soon.poll(async () => (await backend.getState()).tasks.find((t) => t.title === "Send the invoice")?.status).toBe("done");
  await page.keyboard.press("Escape");
  await soon(page).toHaveURL(/\/Mountain$/);
  await soon(page.getByRole("navigation", { name: "The week, round the mountain" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("camp and the lookout are parts of it, and Escape comes back out", async ({ page }) => {
  const { errors } = await climb(page, {}, "/Mountain?view=camp");
  await soon(page.getByTestId("camp")).toBeVisible();
  await page.keyboard.press("Escape");
  await soon(page).toHaveURL(/\/Mountain$/);
  await page.goto("/Mountain?view=range");
  await soon(page.getByTestId("range").getByRole("button", { name: /^Vesuvius/ })).toBeVisible({ timeout: 90_000 });
  await soon(page.locator(".world-peak:not([data-away])").first()).toBeVisible({ timeout: 90_000 });
  expect(errors).toEqual([]);
});

test("tags go on and off it and things go where they are put, and stay there", async ({ page }) => {
  const { backend } = await climb(page);
  await page.getByRole("button", { name: "Arrange the mountain" }).click();
  await soon(place(page, /^garden/)).toHaveCount(1);
  await page.getByRole("switch", { name: "garden on the mountain" }).click();
  await soon(place(page, /^garden/)).toHaveCount(0);

  const tasks = place(page, /^Tasks/);
  const box = await tasks.boundingBox();
  if (!box) throw new Error("Tasks isn't on the mountain");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + 60, { steps: 5 });
  await page.mouse.up();
  await soon.poll(async () => Object.keys((await backend.getState()).worldLayout?.spots ?? {})).toEqual(["tasks"]);
  expect((await backend.getState()).worldLayout?.tags.sort()).toEqual(["home", "work"]);

  await page.reload();
  await soon(page.locator("[data-testid=world][data-ready]")).toBeVisible({ timeout: 90_000 });
  await soon(place(page, /^garden/)).toHaveCount(0);
  await page.getByRole("button", { name: "Arrange the mountain" }).click();
  await page.getByRole("button", { name: "Put it all back" }).click();
  await soon(place(page, /^garden/)).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await soon(place(page, /^garden/)).toHaveCount(0);
});

test.describe("by finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("a tap shows a place in the glass, and going in is the next one", async ({ page }) => {
    await climb(page);
    await place(page, /^Today/).tap();
    await soon(glance(page).getByRole("heading", { name: "Today" })).toBeVisible();
    await soon(page).toHaveURL(/\/Mountain$/);
    await glance(page).getByRole("button", { name: "Open Today" }).tap();
    await soon(page).toHaveURL(/\/Today$/);
  });

  test("the tools are one button, and nothing in the window is cut off by its edge", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await climb(page);
    await soon.poll(() => page.locator(".world-mark:not([data-away], [data-quiet])").count()).toBeGreaterThan(3);
    const whole = async (what: string) => {
      const boxes = await page.locator(what).evaluateAll((all) => all.map((el) => { const b = el.getBoundingClientRect(); return [b.left, b.right]; }));
      expect(boxes.length).toBeGreaterThan(0);
      for (const [left, right] of boxes) { expect(left).toBeGreaterThanOrEqual(0); expect(right).toBeLessThanOrEqual(360); }
    };
    await whole(".world-mark:not([data-away], [data-quiet])");
    // The summit's name is below the week, not under it.
    const week = await page.getByRole("navigation", { name: "The week, round the mountain" }).boundingBox();
    const summit = await place(page, /^Saddle|climbed$|today's mountain$/).first().boundingBox();
    expect(summit!.y).toBeGreaterThanOrEqual(week!.y + week!.height);

    await page.getByRole("button", { name: "More to do here" }).tap();
    await page.getByRole("menuitem", { name: "Stand on the mountain" }).tap();
    await soon(page.getByRole("button", { name: "Back up", exact: true })).toBeVisible();
    await soon(page.locator(".world-foot").getByRole("link", { name: "Climb it" })).toBeVisible();
    await whole(".world-foot > *");
  });
});
