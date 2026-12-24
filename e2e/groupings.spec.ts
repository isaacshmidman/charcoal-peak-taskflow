import { expect, test, type Page } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

const day = (offsetDays = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const priority = { id: "priority-default", name: "Normal", color: "blue", order: 0 };

const task = (id: string, title: string, offset: number, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  description: "",
  priority_id: priority.id,
  status: "todo",
  task_type: "one_time",
  recurrence: "none",
  due_date: day(offset),
  task_time: "",
  tags: [],
  created_date: new Date().toISOString(),
  ...extra,
});

test("Groupings shows one board at a time and remembers which", async ({ page }) => {
  await installMockBackend(page, {
    priorities: [priority],
    tasks: [task("a", "Pay rent", 0, { tags: ["home"] }), task("b", "Book flights", 1, { tags: ["travel"] })],
  });
  await page.goto("/Groupings");

  // By date: the four hills that look ahead, and no overdue ones —
  // nothing is overdue, so there is nothing to show for them.
  await expect(page.getByTestId("group-tod")).toContainText("Pay rent");
  await expect(page.getByTestId("group-tom")).toContainText("Book flights");
  await expect(page.getByTestId("group-next7")).toBeVisible();
  await expect(page.getByTestId("group-future")).toBeVisible();
  await expect(page.getByTestId("group-past")).toHaveCount(0);
  await expect(page.getByTestId("group-yest")).toHaveCount(0);
  await expect(page.getByTestId("group-noDue")).toHaveCount(0);

  await page.getByRole("button", { name: "By tag" }).click();
  await expect(page.getByTestId("group-tag-home")).toContainText("Pay rent");
  await expect(page.getByTestId("group-tag-travel")).toContainText("Book flights");
  await expect(page.getByTestId("group-tod")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("button", { name: "By tag" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("group-tag-home")).toBeVisible();
});

test("an overdue task gets its own hill, and its date button moves it to today", async ({ page }) => {
  const api = await installMockBackend(page, {
    priorities: [priority],
    tasks: [task("late", "Return library books", -4)],
  });
  await page.goto("/Groupings");

  const past = page.getByTestId("group-past");
  await expect(past).toContainText("Return library books");

  await page.getByRole("button", { name: /Change the date of Return library books/ }).click();
  await page.getByRole("button", { name: "Today", exact: true }).click();

  await expect(page.getByTestId("group-tod")).toContainText("Return library books");
  // Nothing is overdue any more, so the hill is gone.
  await expect(past).toHaveCount(0);
  await expect.poll(async () => (await api.getState()).tasks.find((t) => t.id === "late")?.due_date).toBe(day(0));
});

test("a new task made on Groupings starts on today, so it can be saved straight away", async ({ page }) => {
  const api = await installMockBackend(page, { priorities: [priority], tasks: [] });
  await page.goto("/Groupings");
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByTestId("task-form-title").fill("Water the plants");
  // It used to open with no date, leaving Create disabled until one was picked.
  await expect(page.getByTestId("task-form-submit")).toBeEnabled();
  await page.getByTestId("task-form-submit").click();
  await expect(page.getByTestId("group-tod")).toContainText("Water the plants");
  await expect.poll(async () => (await api.getState()).tasks[0]?.due_date).toBe(day(0));
});

test("the tag board says so when nothing is tagged", async ({ page }) => {
  await installMockBackend(page, { priorities: [priority], tasks: [task("a", "Pay rent", 0)] });
  await page.goto("/Groupings");
  await page.getByRole("button", { name: "By tag" }).click();
  await expect(page.getByTestId("groupings-no-tags")).toContainText("No tagged tasks yet");
});

/** Pick a task up and set it down on another hill, the way a hand does. */
async function carry(page: Page, title: string, to: string) {
  const card = page.getByRole("button", { name: title, exact: true });
  await expect(card).toHaveCount(1);
  // Hovering waits for a card that's still travelling to come to rest.
  await card.hover({ position: { x: 20, y: 8 } });
  const from = (await card.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 20, { steps: 4 });
  const hill = (await page.getByTestId(to).boundingBox())!;
  await page.mouse.move(hill.x + hill.width / 2, hill.y + 40, { steps: 10 });
  await page.mouse.up();
}

test("carrying a task to another hill gives it that date, into the sky takes it away, and Undo puts it back", async ({ page }) => {
  const api = await installMockBackend(page, {
    priorities: [priority],
    tasks: [task("rent", "Pay rent", 0), task("weekly", "Water plants", 0, { task_type: "recurring", recurrence: "weekly" })],
  });
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/Groupings");
  const due = async (id: string) => (await api.getState()).tasks.find((t) => t.id === id)?.due_date;
  await expect(page.getByTestId("group-tod")).toContainText("Pay rent");

  await carry(page, "Pay rent", "group-tom");
  await expect(page.getByTestId("group-tom")).toContainText("Pay rent");
  await expect.poll(() => due("rent")).toBe(day(1));
  await page.getByTestId("delete-toast-undo").click();
  await expect.poll(() => due("rent")).toBe(day(0));

  // Farther off: the first day of that stretch.
  await carry(page, "Pay rent", "group-next7");
  await expect.poll(() => due("rent")).toBe(day(2));
  await expect(page.getByTestId("group-tod")).not.toContainText("Pay rent");

  // The sky opens while a task is in the hand.
  const from = (await page.getByRole("button", { name: "Pay rent", exact: true }).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 4 });
  await expect(page.getByTestId("group-noDue")).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId("group-noDue")).toHaveCount(0);

  // A repeating task has to keep a date.
  await carry(page, "Water plants", "group-tom");
  await expect.poll(() => due("weekly")).toBe(day(1));
});

test("a task put back before it has quite left can be seen, and carried again", async ({ page }) => {
  const api = await installMockBackend(page, { priorities: [priority], tasks: [task("rent", "Pay rent", 0), task("b", "Water plants", 0)] });
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/Groupings");
  const due = async () => (await api.getState()).tasks.find((t) => t.id === "rent")?.due_date;
  await expect(page.getByTestId("group-tod")).toContainText("Pay rent");
  // Undo as soon as it can be, while the card is still on its way out. (For
  // 50 ms after a drop the drag library swallows clicks.)
  await page.evaluate(() => {
    const seen = new MutationObserver(() => {
      const undo = document.querySelector<HTMLElement>('[data-testid="delete-toast-undo"]');
      if (!undo) return;
      seen.disconnect();
      setTimeout(() => undo.click(), 80);
    });
    seen.observe(document.body, { childList: true, subtree: true });
  });
  await carry(page, "Pay rent", "group-tom");
  await expect(page.getByTestId("group-tom")).toContainText("Open ground.");
  await expect(page.getByTestId("group-tod")).toContainText("Pay rent");
  await expect.poll(due).toBe(day(0));

  await carry(page, "Pay rent", "group-next7");
  await expect.poll(due).toBe(day(2));
});
