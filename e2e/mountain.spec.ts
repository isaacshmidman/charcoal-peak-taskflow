import { expect, test } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";
import { wednesday, week } from "./utils/mountainData";

/**
 * Getting around by the mountain, in a browser that can't draw it: that it
 * is where the app opens, that everything on it can be read and reached as
 * a plain list, that every page has the way back, and that the links along
 * the top can be had instead. (Drawn, it is in mountain-3d.spec.ts.)
 */

// Said outright, because some machines' browsers draw it in software unasked.
test.use({
  timezoneId: "America/New_York",
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ["--disable-3d-apis"] },
});

test("the app opens on it, with every place, what is there, and what is next", async ({ page }) => {
  await wednesday(page);
  await installMockBackend(page, { ...week, gettingAround: "mountain" });
  await page.goto("/");
  await expect(page).toHaveURL(/\/Mountain$/);
  await expect(page.getByRole("heading", { name: "The mountain" })).toBeVisible();
  const places = page.getByRole("list", { name: "Places" });
  await expect(places.getByRole("link", { name: /^Today First, Chase the last one\. 2 to go, 1 late/ })).toBeVisible();
  await expect(places.getByRole("link", { name: /^work .* 2 to do, 1 late/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "Finish Chase the last one" }).click();
  await expect(places.getByRole("link", { name: /^Today First, Send the invoice/ })).toBeVisible();

  await places.getByRole("link", { name: /^Notes/ }).click();
  await expect(page).toHaveURL(/\/Notes/);
  // No row of links; one way back.
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Calendar" })).toHaveCount(0);
  await page.getByRole("link", { name: "The mountain" }).click();
  await expect(page).toHaveURL(/\/Mountain\?at=notes$/);
});

test("the links along the top can be had instead, and the mountain again", async ({ page }) => {
  await wednesday(page);
  await installMockBackend(page, { ...week, gettingAround: "mountain" });
  await page.goto("/Settings");
  await expect(page.getByRole("link", { name: "The mountain" })).toBeVisible();
  await page.getByRole("button", { name: /Appearance/ }).first().click();
  await page.getByRole("combobox", { name: "Get around by" }).click();
  await page.getByRole("option", { name: "Links" }).click();
  await expect(page.getByRole("link", { name: "Calendar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "The mountain" })).toHaveCount(0);
  await page.goto("/");
  await expect(page).toHaveURL(/\/Home$/);
  await page.keyboard.press("g");
  await page.keyboard.press("o");
  await expect(page).toHaveURL(/\/Mountain$/);
});

test("on a phone the bar is the mountain, the map, adding, search and Settings", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await wednesday(page);
  await installMockBackend(page, { ...week, gettingAround: "mountain" });
  await page.goto("/Calendar");
  const tabs = page.getByTestId("phone-tabs");
  await expect(tabs.getByRole("link")).toHaveText(["Mountain", "Settings"]);
  await tabs.getByRole("button", { name: "Unfold the map" }).click();
  // It can be put away once it is unfolded.
  await expect(page.getByRole("dialog", { name: "The map" })).toHaveAttribute("data-phase", "open", { timeout: 20_000 });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "The map" })).toHaveCount(0);
  await tabs.getByRole("link", { name: "Mountain" }).click();
  await expect(page).toHaveURL(/\/Mountain\?at=calendar$/);
});
