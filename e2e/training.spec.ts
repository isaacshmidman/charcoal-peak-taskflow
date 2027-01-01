import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";
import { week } from "./utils/mountainData";

/**
 * Training: breathing along from the first word to the last, pausing and
 * stopping, coming from a climb and going back to it, and turning it off.
 * Where nothing can be drawn in 3D, so the clock can be run on quickly;
 * the clearing itself is looked at in mountain-3d.spec.ts.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1280, height: 800 } });

async function visit(page: Page, path: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-12-16T10:20:00-05:00") });
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error one of its several shapes
    HTMLCanvasElement.prototype.getContext = function getContext(kind: string, ...rest: unknown[]) {
      // @ts-expect-error the same
      return kind === "webgl2" ? null : real.call(this, kind, ...rest);
    };
  });
  await installMockBackend(page, { ...week, gettingAround: "mountain" });
  await page.goto(path);
  return errors;
}

test("an exercise is followed to its end, and how it felt is kept on the device", async ({ page }) => {
  const errors = await visit(page, "/Mountain");
  await page.getByRole("list", { name: "Places" }).getByRole("link", { name: /^Training/ }).click();
  await expect(page).toHaveURL(/view=training$/);
  await page.getByRole("button", { name: "Settle, 1 minute" }).click();
  const word = page.getByTestId("breath-word");
  await expect(word).toContainText("Get comfortable");
  // The keyboard is where the way to pause is.
  await expect(page.getByRole("button", { name: "Pause" })).toBeFocused();
  await page.clock.runFor(3200);
  await expect(word).toContainText("Breathe in");
  await expect(page.getByRole("status").filter({ hasText: "Breathe in" })).toHaveCount(1);

  // Paused, no time goes by.
  await page.keyboard.press("Enter");
  await expect(word).toContainText("Paused");
  await page.clock.fastForward(20_000);
  await page.getByRole("button", { name: "Go on" }).click();
  await expect(word).toContainText("Breathe in");
  await page.clock.runFor(5000);
  await expect(word).toContainText("Let it all out");

  await page.clock.fastForward(56_000);
  await expect(page.getByTestId("breathed")).toBeVisible();
  await page.getByRole("button", { name: "Calmer" }).click();
  await expect(page.getByRole("button", { name: "Calmer" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("breathLog") || "[]"))).toEqual([{ id: "settle", day: "2026-12-16", minutes: 1, felt: "calmer" }]);
  await page.getByRole("button", { name: "Breathe again" }).click();
  await expect(page.getByRole("heading", { name: "Training" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("stopping early goes back to the choice, and keeps nothing", async ({ page }) => {
  await visit(page, "/Mountain?view=training");
  await page.getByRole("button", { name: "Slow, 3 minutes" }).click();
  await page.clock.runFor(9000);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("button", { name: "Slow, 3 minutes" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("breathLog"))).toBeNull();
});

test("it is offered before a climb, and leads back to it", async ({ page }) => {
  await visit(page, "/Mountain?climb=a");
  await page.getByRole("link", { name: "Breathe for a minute or two first" }).click();
  // The one for focus comes first.
  await expect(page.getByTestId("training").getByRole("heading", { level: 2 })).toHaveText(["Steady", "Settle", "Slow"]);
  await page.getByRole("button", { name: "Steady, 2 minutes" }).click();
  await page.clock.fastForward(132_000);
  await page.getByRole("link", { name: "Climb Send the invoice" }).click();
  await expect(page.getByTestId("climb-start")).toBeVisible();
});

test("turned off in Settings, it is nowhere to be found", async ({ page }) => {
  await visit(page, "/Settings");
  await page.getByRole("button", { name: /Appearance/ }).first().click();
  await page.getByRole("switch", { name: "Show Training" }).click();
  await page.goto("/Mountain");
  await expect(page.getByRole("list", { name: "Places" }).getByRole("link", { name: /^Notes/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Places" }).getByRole("link", { name: /^Training/ })).toHaveCount(0);
  await page.goto("/Mountain?climb=a");
  await expect(page.getByTestId("climb-start")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Breathe/ })).toHaveCount(0);
});
