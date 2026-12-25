import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * Zephyrly Plus in the app. The server enforces every limit
 * (backend/plans.js, tested there); these check that the app says so
 * calmly, and that buying goes to Stripe and back.
 */

const defaultPriority = { id: "priority-1", name: "Medium", order: 1, color: "slate" };
const basic = (buyable = true, taxAdded = false) => ({
  plan: "basic",
  source: null,
  since: null,
  limits: { storage_bytes: 500_000_000, active_schedules: 1, calendar_sync: false, ai_apps: false },
  buy: buyable ? { available: true, price: { amount: 900, currency: "usd", label: "$9", tax_added: taxAdded } } : { available: false, price: null },
});
const note = (id: string, title: string, overrides: Record<string, any> = {}) => ({
  id, title, content_json: "", content_text: "", tags: [], pinned: false, priority_id: "",
  created_date: new Date().toISOString(), updated_date: new Date().toISOString(), ...overrides,
});

async function openPlus(page: Page) {
  await page.goto("/Settings");
  await page.getByText("Zephyrly Plus", { exact: true }).click();
}

test("a founding member sees they have Plus, and nothing to buy", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority] });
  await openPlus(page);
  await expect(page.getByTestId("plus-plan")).toHaveText("You have Zephyrly Plus");
  await expect(page.getByTestId("plus-section")).toContainText("A founding member");
  await expect(page.getByTestId("plus-buy")).toHaveCount(0);
});

test("Basic can buy Plus on Stripe's page, and coming back confirms it", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], billing: basic() });
  await page.route("https://checkout.stripe.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Stripe Checkout</h1>" }));
  await openPlus(page);
  await expect(page.getByTestId("plus-plan")).toHaveText("You're on Basic");
  await expect(page.getByTestId("plus-section")).toContainText("It isn't refundable");
  // $9 is the whole price here: no word of tax.
  await expect(page.getByTestId("plus-tax-note")).toHaveCount(0);
  await page.getByTestId("plus-buy").click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//);

  // Stripe sends the person back; the server is asked before anything changes.
  await page.goto("/Settings?plus=done&session_id=cs_test_paid_123");
  await expect(page.getByTestId("plus-notice")).toHaveText("Welcome to Zephyrly Plus. Thank you!");
  await expect(page.getByTestId("plus-plan")).toHaveText("You have Zephyrly Plus");
  // …and stays so: the plan asked for as the page opened doesn't land on top.
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("plus-plan")).toHaveText("You have Zephyrly Plus");
  await expect(page).toHaveURL(/\/Settings#plus$/);
});

test("when tax may go on top of the price, Basic is told before paying", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], billing: basic(true, true) });
  await openPlus(page);
  await expect(page.getByTestId("plus-buy")).toHaveText("Get Plus: $9 once");
  await expect(page.getByTestId("plus-tax-note")).toHaveText("Sales tax or VAT may be added at checkout, depending on where you live.");
});

test("cancelling at Stripe changes nothing, and says so", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], billing: basic() });
  await page.goto("/Settings?plus=cancelled");
  await expect(page.getByTestId("plus-notice")).toHaveText("No payment was made.");
  await expect(page.getByTestId("plus-plan")).toHaveText("You're on Basic");
});

test("with buying not set up, Basic is told so instead of shown a button", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority], billing: basic(false) });
  await openPlus(page);
  await expect(page.getByText("Plus can't be bought here yet.")).toBeVisible();
  await expect(page.getByTestId("plus-buy")).toHaveCount(0);
});

test("Basic meets Plus features calmly: calendars, AI apps, a second schedule", async ({ page }) => {
  const scheduleOn = JSON.stringify({ v: 1, enabled: true, gap: 0, slot: 60, cascade: "shift", now: true, slots: [{ id: "s1", start: 0, end: 1440, text: "" }] });
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    billing: basic(),
    notes: [note("mon", "Monday", { schedule_json: scheduleOn }), note("tue", "Tuesday")],
  });

  await page.goto("/Settings");
  await page.getByText("Calendars", { exact: true }).click();
  await expect(page.getByTestId("plus-prompt")).toContainText("Google and Apple Calendar sync is part of Zephyrly Plus.");
  await expect(page.getByRole("button", { name: "Connect", exact: true })).toHaveCount(0);

  await page.goto("/Settings");
  await page.getByText("Connected apps", { exact: true }).click();
  await expect(page.getByTestId("plus-prompt")).toContainText("Connecting AI apps is part of Zephyrly Plus.");
  await expect(page.getByTestId("ai-token-create")).toHaveCount(0);

  // Monday already shows as a schedule: Tuesday's switch explains instead.
  await page.goto("/Notes");
  await page.getByTestId("note-row-tue").click();
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await expect(page.getByTestId("schedule-limit")).toContainText("“Monday” is showing as a schedule.");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("switch", { name: "Schedule builder" })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("schedule-builder")).toHaveCount(0);
  await page.getByRole("switch", { name: "Schedule builder" }).click();
  await page.getByRole("button", { name: "See Plus" }).click();
  await expect(page.getByTestId("plus-section")).toBeVisible();
});

test("Basic can plan tomorrow by the fire by putting the schedule that is on away", async ({ page }) => {
  const scheduleOn = JSON.stringify({ v: 1, enabled: true, gap: 0, slot: 60, cascade: "shift", now: true, slots: [{ id: "s1", start: 0, end: 1440, text: "Rest" }] });
  const api = await installMockBackend(page, {
    tasks: [], priorities: [defaultPriority], billing: basic(), notes: [note("mon", "Monday", { schedule_json: scheduleOn })],
  });
  await page.goto("/Mountain?view=camp");
  const plan = page.getByRole("button", { name: "Plan tomorrow's hours" });
  await plan.click();
  await expect(page.getByTestId("schedule-limit")).toContainText("“Monday” is showing as a schedule.");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByTestId("route-card")).toHaveCount(0);
  await plan.click();
  await page.getByRole("button", { name: "Put it away" }).click();
  await expect(page.getByTestId("route-card").getByTestId("schedule-slot")).toHaveCount(10);
  // Put away, not thrown away: what was written on it is still there.
  const monday = (await api.getState()).notes.find((n: any) => n.id === "mon");
  expect(JSON.parse(monday.schedule_json)).toMatchObject({ enabled: false, slots: [{ text: "Rest" }] });
});
