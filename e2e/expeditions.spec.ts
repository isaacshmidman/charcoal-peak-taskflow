import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";
import { holdToast } from "./utils/toast";

/**
 * Expeditions: a big goal as a mountain of its own. That planning one makes
 * ordinary tasks with its tag, that ticking them climbs it wherever they
 * are ticked, the camps and the top of it, and that giving one up loses
 * nothing.
 */

test.use({ timezoneId: "America/New_York", viewport: { width: 1440, height: 900 } });

const priorities = [{ id: "p", name: "Medium", order: 2, color: "slate" }];
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, description: "", priority_id: "p", status: "todo", task_type: "one_time", recurrence: "none",
  due_date: "", task_time: "", task_end_time: "", tags: [], completed_at: "", created_date: `2026-12-01T10:00:${id.length}0Z`, ...extra,
});
const expedition = (more: Record<string, unknown> = {}) => JSON.stringify({ v: 1, by: "2026-12-30", started: "2026-12-01", reached: "", ...more });
const steps = (count: number, done: number) => Array.from({ length: count }, (_, i) => task(`s${i}`, `Step ${i + 1}`, {
  tags: ["Move house"], order: i, ...(i < done ? { status: "done", completed_at: `2026-12-0${i + 2}T12:00:00.000Z` } : {}),
}));
const now = (page: Page) => page.clock.setFixedTime(new Date("2026-12-16T10:20:00-05:00"));
const calm = (page: Page) => page.emulateMedia({ reducedMotion: "reduce" });

test("planning one makes its steps ordinary tasks, a day on each, and the mountain is there to climb", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await now(page);
  const api = await installMockBackend(page, { tasks: [], priorities });
  await page.goto("/Mountain?view=expeditions");
  await page.getByRole("button", { name: /^Plan an expedition/ }).click();
  const plan = page.getByTestId("set-off");
  await expect(plan.getByRole("button", { name: "Set off" })).toBeDisabled();
  await plan.getByLabel("What's the summit?").fill("Run a marathon");
  await plan.getByRole("button", { name: "2 weeks" }).click();
  await plan.getByLabel("The steps up, one on each line").fill("- Buy shoes\n- Run 5 km\n\n- Rest\n- Run the marathon");
  await expect(plan.getByText(/4 steps, 1 camp/)).toBeVisible();
  await plan.getByRole("button", { name: "Set off" }).click();

  await expect(page).toHaveURL(/\/Mountain\?to=Run%20a%20marathon$/);
  const way = page.getByRole("list", { name: "The way up Run a marathon" });
  await expect(way.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByTestId("expedition-plan").getByText("Summit on Wed, Dec 30")).toBeVisible();

  const { tasks, savedTags } = await api.getState();
  expect(tasks.sort((a: any, b: any) => a.order - b.order).map((t: any) => [t.title, t.tags, t.due_date])).toEqual([
    ["Buy shoes", ["Run a marathon"], "2026-12-19"], ["Run 5 km", ["Run a marathon"], "2026-12-23"], ["Rest", ["Run a marathon"], "2026-12-27"], ["Run the marathon", ["Run a marathon"], "2026-12-30"],
  ]);
  const saved = savedTags.find((t: any) => t.name === "Run a marathon");
  expect(JSON.parse(saved.expedition_json)).toEqual({ v: 1, by: "2026-12-30", started: "2026-12-16", reached: "" });
  expect(errors).toEqual([]);
});

test("ticking the steps climbs it, and at the top there is a flag to plant and a page to write", async ({ page }) => {
  await calm(page);
  await now(page);
  const api = await installMockBackend(page, { tasks: steps(8, 6), priorities, notes: [], savedTags: [{ id: "tag", name: "Move house", expedition_json: expedition() }] });
  await page.goto("/Mountain?view=expeditions");
  await page.getByRole("link", { name: "Move house. 6 of 8 steps" }).click();
  const plan = page.getByTestId("expedition-plan");
  await expect(plan.getByText("2,830 m up. Above camp 2, the last one.")).toBeVisible();

  await page.getByRole("checkbox", { name: "Step 7" }).click();
  await expect(plan.getByText(/^3,305 m up/)).toBeVisible();
  await page.getByRole("checkbox", { name: "Step 8" }).click();
  await expect(plan.getByText("The top. 3,776 m.")).toBeVisible();
  await plan.getByRole("button", { name: "Plant the flag" }).click();
  await expect(plan.getByRole("button", { name: "Plant the flag" })).toHaveCount(0);
  await expect(page.getByText("Reached on December 16")).toBeVisible();
  await plan.getByRole("button", { name: "Write it in the journal" }).click();
  await expect(page).toHaveURL(/\/Notes/);

  const { tasks, notes, savedTags } = await api.getState();
  expect(tasks.every((t: any) => t.status === "done")).toBe(true);
  expect(JSON.parse(savedTags[0].expedition_json).reached).toBe("2026-12-16");
  expect(notes[0].title).toBe("Move house: the summit");
  expect(notes[0].content_text).toContain("To camp 1");
});

test("a step ticked on another page is news when it gets to a camp", async ({ page }) => {
  await now(page);
  await installMockBackend(page, { tasks: steps(8, 1), priorities, savedTags: [{ id: "tag", name: "Move house", expedition_json: expedition() }] });
  await page.goto("/Active?tag=Move%20house");
  // A tag's page keeps its expedition in the page's one menu.
  const stepsUp = async (words: string) => {
    await page.getByRole("button", { name: "List options" }).click();
    await expect(page.getByRole("menuitem", { name: `Expedition: ${words}` })).toHaveAttribute("href", "/Mountain?to=Move%20house");
    await page.keyboard.press("Escape");
  };
  await stepsUp("1 of 8 steps up");
  const finish = (id: string) => page.getByTestId(`task-toggle-${id}`).click();
  await finish("s1");
  await stepsUp("2 of 8 steps up");
  await expect(page.getByTestId("expedition-news")).toHaveCount(0);
  await finish("s2");
  const news = page.getByTestId("expedition-news");
  await expect(news).toContainText("Camp 1 on Move house");
  await news.getByRole("link", { name: "Look" }).click();
  await expect(page.getByTestId("expedition-plan").getByText(/At camp 1/)).toBeVisible();
});

test("the steps without a day can be spread out, and put back", async ({ page }) => {
  await calm(page);
  await now(page);
  const api = await installMockBackend(page, { tasks: steps(4, 1), priorities, savedTags: [{ id: "tag", name: "Move house", expedition_json: expedition({ by: "2026-12-22" }) }] });
  await page.goto("/Mountain?to=Move%20house");
  const dates = async () => (await api.getState()).tasks.map((t: any) => t.due_date);
  const toast = await holdToast(page);
  await page.getByLabel("Leave weekends free").check();
  await page.getByRole("button", { name: "Spread the steps over the days left" }).click();
  await expect.poll(dates).toEqual(["", "2026-12-17", "2026-12-21", "2026-12-22"]);
  await toast.release();
  await page.getByTestId("delete-toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(dates).toEqual(["", "", "", ""]);
});

test("breaking camp makes it an ordinary tag again, with every task still there", async ({ page }) => {
  await calm(page);
  await now(page);
  const api = await installMockBackend(page, { tasks: steps(4, 1), priorities, savedTags: [{ id: "tag", name: "Move house", expedition_json: expedition() }] });
  await page.goto("/Mountain?to=Move%20house");
  await page.getByTestId("expedition-plan").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: /^Break camp/ }).click();
  await expect(page).toHaveURL(/\/Mountain\?view=expeditions$/);
  // It could be one again: it is offered.
  await expect(page.getByRole("button", { name: "Move house 3 to do" })).toBeVisible();
  const { tasks, savedTags } = await api.getState();
  expect(savedTags[0]).toMatchObject({ name: "Move house", expedition_json: "" });
  expect(tasks.filter((t: any) => t.tags.includes("Move house"))).toHaveLength(4);
});

test("the next one stands on Home's horizon, and leaves with the climb", async ({ page }) => {
  await now(page);
  await installMockBackend(page, { tasks: steps(8, 3), priorities, savedTags: [{ id: "tag", name: "Move house", expedition_json: expedition() }] });
  await page.goto("/Home");
  const far = page.getByTestId("on-horizon");
  await expect(far).toHaveAccessibleName("Move house: at camp 1, 14 days to go");
  await far.click();
  await expect(page.getByRole("list", { name: "The way up Move house" }).getByRole("listitem")).toHaveCount(8);
  await page.evaluate(() => localStorage.setItem("climbHidden", "true"));
  await page.goto("/Home");
  await expect(page.getByTestId("home-lead")).toContainText("Nothing");
  await expect(page.getByTestId("on-horizon")).toHaveCount(0);
});

test("phone: the plan is folded over the top, and the way fits beside it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await calm(page);
  await now(page);
  await installMockBackend(page, { tasks: steps(8, 3), priorities, savedTags: [{ id: "tag", name: "Move house", expedition_json: expedition() }] });
  await page.goto("/Mountain?to=Move%20house");
  const plan = page.getByTestId("expedition-plan");
  await expect(plan).toContainText("3 of 8 steps, 14 days to go");
  await expect(plan.getByLabel("Add a step")).toHaveCount(0);
  const go = page.getByRole("link", { name: "Climb it now" });
  await expect(go).toBeInViewport({ ratio: 1 });
  await plan.getByRole("button", { name: "Unfold the plan" }).click();
  await plan.getByLabel("Add a step").fill("Wave goodbye");
  await page.keyboard.press("Enter");
  await expect(plan).toContainText("3 of 9 steps");
  await page.keyboard.press("Escape");
  await expect(plan.getByLabel("Add a step")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
