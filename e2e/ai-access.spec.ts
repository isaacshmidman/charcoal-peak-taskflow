import { expect, test } from "@playwright/test";
import { installMockBackend } from "./utils/mockBackend";

/**
 * Settings → Connected apps. What an AI token can and can't do is covered
 * by the backend tests (backend/ai/*.test.js, server.test.js); here the
 * page itself: making a token, access, disconnecting, and Undo.
 */

const defaultPriority = { id: "priority-1", name: "Medium", order: 1, color: "slate" };

async function openConnectedApps(page) {
  await page.goto("/Settings");
  await page.getByText("Connected apps").click();
  await expect(page.getByRole("heading", { name: "AI apps", exact: true })).toBeVisible();
}

test("making a token shows it once with setup lines, then the connection can be allowed changes and disconnected", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority] });
  await openConnectedApps(page);
  await expect(page.getByTestId("ai-no-grants")).toHaveText("Nothing connected yet.");

  const create = page.getByTestId("ai-token-create");
  await expect(create).toBeDisabled();
  await page.getByTestId("ai-token-label").fill("Claude Code");
  await create.click();

  const token = page.getByTestId("ai-token-value");
  await expect(token).toHaveText("zeph_pat_e2e1");
  await expect(page.getByText("Copy this token now. It won't be shown again.")).toBeVisible();
  await expect(page.getByTestId("ai-setup-snippet")).toContainText('claude mcp add --transport http zephyrly');
  await expect(page.getByTestId("ai-setup-snippet")).toContainText("Authorization: Bearer zeph_pat_e2e1");
  await page.getByRole("tab", { name: "LM Studio" }).click();
  await expect(page.getByTestId("ai-setup-snippet")).toContainText('"Authorization": "Bearer zeph_pat_e2e1"');
  await page.getByRole("tab", { name: "Siri" }).click();
  await expect(page.getByTestId("ai-siri-steps")).toContainText("What's due in Zephyrly");
  await expect(page.getByTestId("ai-siri-agenda-url")).toHaveText(/\/api\/v1\/tools\/get_agenda$/);
  await expect(page.getByTestId("ai-siri-add-url")).toHaveText(/\/api\/v1\/tools\/create_task$/);
  await expect(page.getByTestId("ai-siri-authorization")).toHaveText("Bearer zeph_pat_e2e1");

  await page.getByRole("button", { name: "Done" }).click();
  await expect(token).toHaveCount(0);

  // Read-only unless allowed: the box was left unticked.
  const row = page.getByTestId("ai-grant-grant-1");
  await expect(row).toContainText("Claude Code");
  await expect(row).toContainText("Can read ·");
  const allow = page.getByRole("switch", { name: "Allow Claude Code to change tasks" });
  await expect(allow).toHaveAttribute("aria-checked", "false");
  await allow.click();
  await expect(row).toContainText("Can read and change tasks");
  await expect(allow).toHaveAttribute("aria-checked", "true");

  await row.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("It stops working straight away.");
  await page.getByRole("alertdialog").getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByTestId("ai-no-grants")).toBeVisible();
});

test("a token made with changes allowed says so", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority] });
  await openConnectedApps(page);
  await page.getByTestId("ai-token-label").fill("LM Studio");
  await page.getByTestId("ai-token-allow-changes").click();
  await page.getByTestId("ai-token-create").click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("ai-grant-grant-1")).toContainText("Can read and change tasks");
});

test("recent changes can be undone, and a delete points to Recently deleted", async ({ page }) => {
  const at = new Date().toISOString();
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiActivity: [
      { id: "act-2", app: "Claude Code", tool: "delete_task", summary: "Moved “Old plan” to Recently deleted.", created_date: at, undo: "recently_deleted" },
      { id: "act-1", app: "Claude Code", tool: "update_task", summary: "Changed “Essay”: date Thu 1 Oct → Fri 2 Oct.", created_date: at, undo: "available" },
    ],
  });
  await openConnectedApps(page);

  const change = page.getByTestId("ai-activity-act-1");
  await expect(change).toContainText("Changed “Essay”: date Thu 1 Oct → Fri 2 Oct.");
  await expect(change).toContainText("Claude Code ·");
  await change.getByRole("button", { name: "Undo" }).click();
  await expect(change).toContainText("Undone");
  await expect(change.getByRole("button", { name: "Undo" })).toHaveCount(0);

  const deletion = page.getByTestId("ai-activity-act-2");
  await expect(deletion.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await deletion.getByRole("link", { name: "In Recently deleted" }).click();
  await expect(page).toHaveURL(/\/RecentlyDeleted$/);
});

const CALLBACK = "https://claude.ai/api/mcp/auth_callback";

/** Catch the trip back to the AI app, which isn't reachable from the test. */
async function catchReturn(page) {
  const returned: string[] = [];
  await page.route("https://claude.ai/**", async (route) => {
    returned.push(route.request().url());
    await route.fulfill({ status: 200, contentType: "text/html", body: "<p>Back in the app</p>" });
  });
  return returned;
}

test("an AI app signing in: the page names it and where it returns, and changes are off unless ticked", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiConnectRequests: { "req-1": { client_name: "Claude", redirect_uri: CALLBACK, wants_changes: true, state: "abc" } },
  });
  const returned = await catchReturn(page);
  await page.goto("/connect/req-1");
  await expect(page.getByRole("heading", { name: "Connect “Claude” to your Zephyrly account?" })).toBeVisible();
  await expect(page.getByTestId("connect-host")).toHaveText("claude.ai");
  const allowChanges = page.getByTestId("connect-allow-changes");
  await expect(allowChanges).toHaveAttribute("aria-checked", "false");

  await page.getByTestId("connect-allow").click();
  await expect(page.getByText("Back in the app")).toBeVisible();
  expect(new URL(returned[0]).searchParams.get("code")).toBe("e2e-code-read");
  expect(new URL(returned[0]).searchParams.get("state")).toBe("abc");
});

test("ticking changes grants them; refusing sends the app access_denied", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiConnectRequests: {
      "req-w": { client_name: "ChatGPT", redirect_uri: CALLBACK, wants_changes: true, state: "w" },
      "req-n": { client_name: "ChatGPT", redirect_uri: CALLBACK, wants_changes: false, state: "n" },
    },
  });
  const returned = await catchReturn(page);
  await page.goto("/connect/req-w");
  await page.getByTestId("connect-allow-changes").click();
  await page.getByTestId("connect-allow").click();
  await expect(page.getByText("Back in the app")).toBeVisible();
  expect(new URL(returned[0]).searchParams.get("code")).toBe("e2e-code-changes");

  await page.goto("/connect/req-n");
  await page.getByTestId("connect-deny").click();
  await expect(page.getByText("Back in the app")).toBeVisible();
  const refused = new URL(returned[1]);
  expect(refused.searchParams.get("error")).toBe("access_denied");
  expect(refused.searchParams.get("code")).toBeNull();
});

test("an expired or used sign-in says so", async ({ page }) => {
  await installMockBackend(page, { tasks: [], priorities: [defaultPriority] });
  await page.goto("/connect/nope");
  await expect(page.getByTestId("connect-gone")).toContainText("expired or was already used");
  await expect(page.getByTestId("connect-allow")).toHaveCount(0);
});

test("someone not signed in signs in first and comes back to the same request", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    currentUser: null,
    aiConnectRequests: { "req-1": { client_name: "Claude", redirect_uri: CALLBACK, state: "abc" } },
  });
  await page.goto("/connect/req-1");
  await expect(page).toHaveURL(/\/login\?next=.*%2Fconnect%2Freq-1/);
});


test("changes ticked by mistake can be unticked, so the app stays read-only", async ({ page }) => {
  // A ticked box used to ignore the click that should untick it.
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiConnectRequests: { "req-u": { client_name: "Claude", redirect_uri: CALLBACK, wants_changes: true, state: "u" } },
  });
  await openConnectedApps(page);
  await page.getByTestId("ai-token-label").fill("Cursor");
  const tokenBox = page.getByTestId("ai-token-allow-changes");
  await tokenBox.click();
  await expect(tokenBox).toHaveAttribute("aria-checked", "true");
  await tokenBox.click();
  await expect(tokenBox).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("ai-token-create").click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("ai-grant-grant-1")).toContainText("Can read");
  await expect(page.getByTestId("ai-grant-grant-1")).not.toContainText("change tasks");

  const returned = await catchReturn(page);
  await page.goto("/connect/req-u");
  const consentBox = page.getByTestId("connect-allow-changes");
  await consentBox.click();
  await expect(consentBox).toHaveAttribute("aria-checked", "true");
  await consentBox.click();
  await expect(consentBox).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("connect-allow").click();
  await expect(page.getByText("Back in the app")).toBeVisible();
  expect(new URL(returned[0]).searchParams.get("code")).toBe("e2e-code-read");
});

test("connecting the same app again says it replaces the old connection, and keeps changes allowed if they were", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiConnectRequests: {
      "req-r": {
        client_name: "Claude",
        redirect_uri: CALLBACK,
        wants_changes: true,
        state: "r",
        existing: { label: "Claude", can_write: true, created_date: "2026-12-03T15:00:00.000Z" },
      },
    },
  });
  const returned = await catchReturn(page);
  await page.goto("/connect/req-r");
  await expect(page.getByTestId("connect-replaces")).toContainText("This replaces the “Claude” connection you added on");
  await expect(page.getByTestId("connect-allow-changes")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("connect-allow").click();
  await expect(page.getByText("Back in the app")).toBeVisible();
  expect(new URL(returned[0]).searchParams.get("code")).toBe("e2e-code-changes");
});

test("Settings shows how to connect sign-in apps, where each connection signs in from, and why one ended", async ({ page }) => {
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiGrants: [
      { id: "g-live", kind: "oauth", label: "Claude", can_write: true, time_zone: "UTC", created_date: "2026-12-03T15:00:00.000Z", last_used_at: null, redirect_host: "claude.ai", status: "needs_reconnect" },
      { id: "g-ended", kind: "oauth", label: "ChatGPT", can_write: false, time_zone: "UTC", created_date: "2026-12-01T15:00:00.000Z", last_used_at: null, redirect_host: "chatgpt.com", status: "ended", ended_reason: "app", ended_at: "2026-12-10T15:00:00.000Z" },
    ],
  });
  await openConnectedApps(page);

  const steps = page.getByTestId("ai-sign-in-apps");
  await expect(page.getByTestId("ai-sign-in-url")).toHaveText(/\/api\/mcp$/);
  await expect(page.getByTestId("ai-sign-in-steps")).toContainText("Add custom connector");
  await steps.getByRole("tab", { name: "ChatGPT" }).click();
  await expect(page.getByTestId("ai-sign-in-steps")).toContainText("Developer mode");

  const live = page.getByTestId("ai-grant-g-live");
  await expect(live).toContainText("Signs in from claude.ai · added");
  await expect(live.getByTestId("ai-grant-needs-reconnect")).toHaveText("Needs reconnecting");

  const ended = page.getByTestId("ai-grant-g-ended");
  await expect(ended).toContainText("Disconnected");
  await expect(ended.getByTestId("ai-grant-ended")).toContainText("ChatGPT disconnected itself");
  await ended.getByRole("button", { name: "Clear" }).click();
  await expect(ended).toHaveCount(0);
  await expect(live).toBeVisible();
});

test("a connection's recent problems: the newest in a line, the earlier ones a tap away, none after a quiet week", async ({ page }) => {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  const problem = (code, message, minutes, count = 1) => ({ code, message, count, first_at: ago(minutes), last_at: ago(minutes) });
  await installMockBackend(page, {
    tasks: [],
    priorities: [defaultPriority],
    aiGrants: [
      {
        id: "g-claude", kind: "oauth", label: "Claude", can_write: false, time_zone: "UTC", created_date: ago(60 * 24 * 20), last_used_at: ago(5), redirect_host: "claude.ai",
        problems: [
          problem("read_only", "It tried to change something (create_task), but this connection can only read.", 5, 3),
          problem("refresh_refused", "Renewing its sign-in was refused: it sent an outdated token.", 60 * 24),
        ],
      },
      {
        id: "g-quiet", kind: "token", label: "Cursor", can_write: false, time_zone: "UTC", created_date: ago(60 * 24 * 30), last_used_at: ago(5),
        problems: [problem("rate_limited", "Slowed down: it sent more than 120 requests in a minute.", 60 * 24 * 8)],
      },
    ],
  });
  await openConnectedApps(page);
  const problems = page.getByTestId("ai-grant-g-claude").getByTestId("ai-grant-problems");
  await expect(problems).toContainText("Last problem,");
  await expect(problems).toContainText("can only read. (3 times)");
  await expect(page.getByTestId("ai-grant-problems-earlier")).toHaveCount(0);
  await problems.getByRole("button", { name: "Earlier problems (1)" }).click();
  await expect(page.getByTestId("ai-grant-problems-earlier")).toContainText("outdated token");
  await expect(page.getByTestId("ai-grant-g-quiet").getByTestId("ai-grant-problems")).toHaveCount(0);
});
