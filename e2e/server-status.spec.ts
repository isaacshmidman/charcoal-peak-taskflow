import { expect, test } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * Settings → Server: the backups and the server's speed, for the person
 * who runs the server and nobody else (backend/routes/server-status.js).
 */

const admin = { id: "admin-user", email: "admin@example.com", role: "admin" };
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
/**
 * A moment that has passed and is still today on this machine's clock (the
 * browser's too: same time zone). "Half an hour ago" is yesterday for the
 * first half hour after midnight, which failed CI at 00:20 UTC.
 */
const earlierToday = () => {
  const now = Date.now();
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const at = Math.max(now - 0.5 * 3_600_000, (midnight + now) / 2);
  return { at: new Date(at).toISOString(), hours: (now - at) / 3_600_000 };
};

test("the admin sees the last backup and the last hour in Settings", async ({ page }) => {
  const recent = earlierToday();
  await installMockBackend(page, {
    tasks: [],
    priorities: [],
    currentUser: admin,
    serverStatus: {
      backup: {
        on: true, newest: recent.at, count: 14, age_hours: recent.hours, sound: true, problems: [], second_drive: { newest: "x", failure: null },
        rehearsal: { at: hoursAgo(1), backup: "x", ok: true, problems: [] },
      },
      timings: { requests: 1204, half_ms: 9, p95_ms: 28, slow: 0, failed: 0, since: hoursAgo(0.5) },
    },
  });
  await page.goto("/Settings");
  const backup = page.getByTestId("server-status-backup");
  await expect(backup).toContainText(/Last backup\s*Today, .* · 14 kept · on the second drive/);
  await expect(backup).toHaveAttribute("data-trouble", "false");
  await expect(page.getByTestId("server-status-rehearsal")).toContainText(/Last rehearsal\s*Passed, /);
  await expect(page.getByTestId("server-status-rehearsal")).toHaveAttribute("data-trouble", "false");
  await expect(page.getByTestId("server-status-timings")).toContainText("Last hour1,204 requests, 95% under 28 ms");
  // Nothing here makes or puts back a backup.
  await expect(page.getByTestId("server-status").getByRole("button")).toHaveCount(0);
});

test("a backup that stopped three days ago, and a failed rehearsal, are red, with what to do", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [],
    currentUser: admin,
    serverStatus: {
      backup: {
        on: true, newest: hoursAgo(75), count: 14, age_hours: 75, sound: true, problems: [], second_drive: null,
        rehearsal: { at: hoursAgo(80), backup: "2026-12-03_03-12-40", ok: false, problems: ["A file is missing: a.jpg"] },
      },
      timings: { requests: 0, half_ms: null, p95_ms: null, slow: 0, failed: 0, since: hoursAgo(0.2) },
    },
  });
  await page.goto("/Settings");
  const backup = page.getByTestId("server-status-backup");
  await expect(backup).toHaveAttribute("data-trouble", "true");
  await expect(backup).toContainText("No new backup for 3 days");
  const rehearsal = page.getByTestId("server-status-rehearsal");
  await expect(rehearsal).toHaveAttribute("data-trouble", "true");
  await expect(rehearsal).toContainText("Putting back 2026-12-03_03-12-40 failed: A file is missing: a.jpg");
  await expect(page.getByTestId("server-status-timings")).toContainText("Nothing asked yet");
});

test("someone who isn't the admin sees no Server row at all", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [] });
  await page.goto("/Settings");
  await expect(page.getByRole("button", { name: /Signed-in devices/ })).toBeVisible();
  await expect(page.getByText("Server", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("server-status")).toHaveCount(0);
});
