import { expect, test, type Locator, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * The pages agree with each other: how much there is today, what is next,
 * how big a tag's mountain is, and which side of the mountain a place is on
 * are the same wherever they are said or drawn.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1440, height: 900 } });

const priorities = [{ id: "h", name: "High", order: 1, color: "red" }, { id: "p", name: "Medium", order: 2, color: "slate" }];
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "2026-12-16", task_time: "", task_end_time: "", tags: [], completed_at: "", ...extra,
});
const finished = Array.from({ length: 30 }, (_, i) => task(`g${i}`, `Bed ${i}`, { tags: ["garden"], status: "done", due_date: "", completed_at: "2026-11-10T12:00:00.000Z" }));
const tasks = [
  task("a", "Send the invoice", { tags: ["work"] }),
  task("b", "Finish the slides", { tags: ["work"], priority_id: "h" }),
  task("c", "Return the books", { tags: ["work"], due_date: "2026-12-11" }),
  task("d", "Call the bank", { tags: ["garden"], due_date: "2026-12-14" }),
  ...finished,
];
const savedTags = [
  { id: "1", name: "work", created_date: "2026-01-01T00:00:00Z" },
  { id: "2", name: "garden", created_date: "2026-02-01T00:00:00Z" },
];
const open = async (page: Page, more: Record<string, unknown> = {}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setSystemTime(new Date("2026-12-16T10:20:00-05:00"));
  await installMockBackend(page, { tasks, priorities, savedTags, notes: [], ...more });
};
const places = (page: Page) => page.getByTestId("trail-map").getByRole("list", { name: "Places" });
const middle = async (one: Locator) => { const box = (await one.boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2, height: box.height }; };

test("today is counted the same, and the same thing is next, on every page", async ({ page }) => {
  await open(page);
  // A browser with no 3D: the mountain's places in words.
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith("webgl") ? null : (real as any).call(this, kind, ...rest); } as any;
  });
  await page.goto("/Today");
  await expect(page.getByText("2 today, 2 late", { exact: true })).toBeVisible();
  await page.goto("/Home");
  await expect(page.getByTestId("home-lead")).toHaveText("2 today, 2 late.");
  await page.keyboard.press("f");
  await expect(page.getByTestId("fetch-title")).toHaveText("Finish the slides");
  const why = await page.getByTestId("fetch-why").innerText();
  await page.keyboard.press("Escape");
  await page.keyboard.press("u");
  await expect(places(page).getByRole("link", { name: "Today, 2 today, 2 late", exact: true })).toBeVisible();

  await page.goto("/Mountain");
  const plain = page.getByTestId("world-plain");
  await expect(plain.getByRole("checkbox", { name: "Finish Finish the slides" })).toBeVisible();
  await expect(plain.getByRole("link", { name: /^Today/ })).toContainText(`Next, Finish the slides. ${why}`);
  for (const name of [/^Today/, /^Home/]) await expect(plain.getByRole("link", { name })).toContainText("2 today, 2 late");
});

test("the tag with the most finished has the tallest mountain on the board, and the number is what's open", async ({ page }) => {
  await open(page);
  await page.goto("/Groupings");
  await page.getByRole("button", { name: "By tag" }).click();
  const [work, garden] = [page.getByTestId("group-tag-work"), page.getByTestId("group-tag-garden")];
  await expect(work.getByRole("heading")).toHaveText("work 3");
  await expect(garden.getByRole("heading")).toHaveText("garden 1");
  const peak = (group: Locator) => middle(group.locator("svg").first().locator("path").first());
  expect((await peak(garden)).height).toBeGreaterThan((await peak(work)).height + 20);
});

for (const moved of [false, true]) {
  test(`the map has a place on the side it has on the mountain${moved ? ", where it was moved to" : ""}`, async ({ page }) => {
    await open(page, moved ? { worldLayout: { tags: null, spots: { notes: [85, -20] } } } : {});
    await page.goto("/Home");
    await expect(page.getByTestId("home-lead")).toContainText("today");
    await page.keyboard.press("u");
    const at = async (name: RegExp) => (await middle(places(page).getByRole("link", { name }))).x;
    const summit = await at(/of 4 done/);
    expect(await at(/^Your range/)).toBeLessThan(summit - 200);
    expect(await at(/^Expeditions/)).toBeGreaterThan(summit + 200);
    if (moved) await expect.poll(() => at(/^Notes/)).toBeGreaterThan(summit + 200);
    else expect(await at(/^Notes/)).toBeLessThan(summit - 100);
  });
}
