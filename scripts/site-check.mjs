#!/usr/bin/env node
// @ts-check
/**
 * @file The outside check on zephyrly.app, run by GitHub every few minutes
 * (.github/workflows/site-check.yml), from outside the house.
 *
 * Why outside: the watchdog on the box (backend/watchdog/) already restarts
 * the tunnel and then the box when the site stops answering, but it can't
 * tell anyone, and it can't help at all when the box itself is off or
 * offline. From Dec 28, 2026 the site was down for days before anyone knew.
 *
 * What it does: asks /api/health up to three times, a little apart. If
 * every try fails, it opens ONE GitHub issue saying what Cloudflare
 * answered and what that usually means (GitHub emails Isaac, and the
 * GitHub app can notify his phone). While it stays down it adds a comment
 * only when the reason changes, or twice a day. When the site answers
 * again it says for how long it was down and closes the issue.
 *
 * It never fails the workflow run: a failed run would send an email every
 * few minutes for the whole outage. Anything that goes wrong here is
 * printed to the run's log instead.
 */

const LABEL = "site-down";
const TRIES = 3;
const GAP_MS = 40_000;
const TIMEOUT_MS = 20_000;
const REMIND_EVERY_MS = 12 * 60 * 60 * 1000;
/** Marks the issue's comments this script wrote, with the reason they gave. */
const MARK = "<!-- site-check:";

/**
 * What an answer from the public address means.
 * @param {{ status?: number, body?: string, error?: string }} answer
 * @returns {{ up: boolean, reason: string, meaning: string }}
 */
export function classify({ status, body = "", error }) {
  if (error) {
    return {
      up: false,
      reason: `no answer (${error})`,
      meaning: "Nothing answered for zephyrly.app at all: Cloudflare or DNS is having trouble, or the check itself couldn't get out.",
    };
  }
  if (status === 200) return { up: true, reason: "ok", meaning: "" };
  const code = /error code:?\s*(\d{4})/i.exec(body)?.[1];
  if (status === 530 || code === "1033") {
    return {
      up: false,
      reason: `Cloudflare ${status}${code ? ` / error ${code}` : ""}: no tunnel connected`,
      meaning:
        "Cloudflare has no tunnel from the box. The box is off, offline, or its cloudflared container is stopped. If the box is on and online, the watchdog restarts the tunnel within about 5 minutes, then the box if that doesn't help.",
    };
  }
  if (status === 502 || status === 504) {
    return {
      up: false,
      reason: `Cloudflare ${status}: the tunnel is up but the app didn't answer`,
      meaning: "The box and tunnel are fine, but the app container isn't answering: it may be restarting, or stopped.",
    };
  }
  if (status === 403) {
    return {
      up: false,
      reason: "403: Cloudflare turned the check away",
      meaning: "A Cloudflare security setting is blocking automated requests. AI apps are probably blocked too (docs/ai-access.md, \"Cloudflare's AI-bot blocking\").",
    };
  }
  return { up: false, reason: `HTTP ${status}`, meaning: "The app answered, but not with a healthy status: look at its log on the box." };
}

/**
 * What to do with the issue, given this run's result and the open issue (if any).
 * @param {{ up: boolean, reason: string }} result
 * @param {{ number: number, created_at: string, lastReason: string | null, lastNoteAt: string } | null} open
 * @param {number} now
 * @returns {{ kind: "none" } | { kind: "open" } | { kind: "note", why: "changed" | "still" } | { kind: "close" }}
 */
export function decide(result, open, now) {
  if (result.up) return open ? { kind: "close" } : { kind: "none" };
  if (!open) return { kind: "open" };
  if (open.lastReason !== result.reason) return { kind: "note", why: "changed" };
  if (now - Date.parse(open.lastNoteAt) >= REMIND_EVERY_MS) return { kind: "note", why: "still" };
  return { kind: "none" };
}

/** "3 hours 20 minutes", "2 days 4 hours" */
export function duration(ms) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const part = (/** @type {number} */ n, /** @type {string} */ unit) => (n ? `${n} ${unit}${n === 1 ? "" : "s"}` : "");
  return (days ? [part(days, "day"), part(hours, "hour")] : [part(hours, "hour"), part(mins, "minute")]).filter(Boolean).join(" ") || "1 minute";
}

/** @param {string} url */
async function probe(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "zephyrly-site-check" } });
    return { status: response.status, body: (await response.text()).slice(0, 2000) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Up as soon as one try answers; down only if every try fails.
 * @param {string} url
 * @param {(ms: number) => Promise<void>} sleep
 * @param {(url: string) => Promise<{ status?: number, body?: string, error?: string }>} ask
 */
export async function check(url, sleep, ask = probe) {
  let result = classify({ error: "not tried" });
  for (let i = 0; i < TRIES; i++) {
    if (i) await sleep(GAP_MS);
    result = classify(await ask(url));
    if (result.up) return result;
  }
  return result;
}

/** @param {string} text */
const reasonIn = (text) => {
  const at = text.lastIndexOf(MARK);
  return at < 0 ? null : text.slice(at + MARK.length, text.indexOf("-->", at)).trim();
};

async function main() {
  const siteUrl = process.env.SITE_URL || "https://zephyrly.app/api/health";
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  const notify = (process.env.NOTIFY || "").trim();
  if (!repo || !token) throw new Error("GITHUB_REPOSITORY and GITHUB_TOKEN are needed.");

  /** @param {string} path @param {any} [body] @param {string} [method] */
  const gh = async (path, body, method = body ? "POST" : "GET") => {
    const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok && response.status !== 422) throw new Error(`GitHub ${method} ${path}: ${response.status} ${await response.text()}`);
    return response.status === 204 ? null : response.json();
  };

  const result = await check(siteUrl, (ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  console.log(`${new Date().toISOString()} ${siteUrl}: ${result.up ? "up" : `DOWN, ${result.reason}`}`);

  const issues = await gh(`/issues?state=open&labels=${LABEL}&per_page=10`);
  const issue = issues.find((/** @type {any} */ i) => !i.pull_request) || null;
  let open = null;
  if (issue) {
    const comments = await gh(`/issues/${issue.number}/comments?per_page=100`);
    const mine = [issue, ...comments].filter((c) => String(c.body || "").includes(MARK));
    const last = mine[mine.length - 1] || issue;
    open = { number: issue.number, created_at: issue.created_at, lastReason: reasonIn(String(last.body || "")), lastNoteAt: last.created_at };
  }

  const action = decide(result, open, Date.now());
  const stamp = new Date().toUTCString();
  const mention = notify ? `@${notify} ` : "";
  if (action.kind === "open") {
    await gh(`/labels`, { name: LABEL, color: "d93f0b", description: "Opened and closed by the site check" });
    await gh(`/issues`, {
      title: "zephyrly.app is down",
      labels: [LABEL],
      body: [
        `${mention}zephyrly.app stopped answering. Checked ${TRIES} times, ${GAP_MS / 1000} seconds apart, from outside the house (${stamp}).`,
        "",
        `**What it answered:** ${result.reason}`,
        "",
        `**What that usually means:** ${result.meaning}`,
        "",
        "AI apps (Claude, ChatGPT) can't reach Zephyrly until it's back. Steps for the box: docs/whats-left.md, section 1, and the watchdog's log at /DATA/AppData/taskflow/watchdog/watchdog.log.",
        "",
        "This issue closes itself when the site answers again.",
        `${MARK} ${result.reason} -->`,
      ].join("\n"),
    });
  } else if (action.kind === "note" && open) {
    const lead = action.why === "changed" ? "The answer changed" : `Still down, ${duration(Date.now() - Date.parse(open.created_at))} so far`;
    await gh(`/issues/${open.number}/comments`, {
      body: `${lead} (${stamp}).\n\n**What it answered:** ${result.reason}\n\n**What that usually means:** ${result.meaning}\n${MARK} ${result.reason} -->`,
    });
  } else if (action.kind === "close" && open) {
    await gh(`/issues/${open.number}/comments`, {
      body: `${mention}zephyrly.app is answering again (${stamp}). It was down for about ${duration(Date.now() - Date.parse(open.created_at))}. If Claude asks you to connect Zephyrly again, do it once from Claude.`,
    });
    await gh(`/issues/${open.number}`, { state: "closed", state_reason: "completed" }, "PATCH");
  }
  console.log(`issue: ${action.kind}${open ? ` #${open.number}` : ""}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    // Never a failed run: see the top of this file.
    console.error("site check couldn't finish:", error);
  });
}
