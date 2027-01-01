// @ts-nocheck
/* @vitest-environment node */
import { describe, expect, it } from "vitest";
import { check, classify, decide, duration } from "./site-check.mjs";

const HOUR = 3600_000;

describe("the outside site check", () => {
  it("reads what Cloudflare answered into a reason and what it usually means", () => {
    expect(classify({ status: 200, body: '{"ok":true}' }).up).toBe(true);
    const tunnel = classify({ status: 530, body: "error code: 1033" });
    expect(tunnel).toMatchObject({ up: false, reason: "Cloudflare 530 / error 1033: no tunnel connected" });
    expect(tunnel.meaning).toContain("watchdog");
    expect(classify({ status: 502 }).reason).toContain("app didn't answer");
    expect(classify({ status: 403 }).meaning).toContain("AI apps");
    expect(classify({ error: "fetch failed" }).reason).toBe("no answer (fetch failed)");
    expect(classify({ status: 500 }).reason).toBe("HTTP 500");
  });

  it("calls it down only when every try fails, and stops at the first answer", async () => {
    const waits = [];
    const sleep = async (ms) => void waits.push(ms);
    const answers = (list) => async () => list.shift();

    const down = await check("u", sleep, answers([{ status: 530 }, { status: 530 }, { status: 530 }]));
    expect(down.up).toBe(false);
    expect(waits).toHaveLength(2);

    waits.length = 0;
    const blip = await check("u", sleep, answers([{ status: 530 }, { status: 200 }]));
    expect(blip.up).toBe(true);
    expect(waits).toHaveLength(1);
  });

  it("opens one issue for an outage, notes only a changed reason or twice a day, and closes when back", () => {
    const now = Date.parse("2027-01-01T12:00:00Z");
    const down = { up: false, reason: "Cloudflare 530: no tunnel connected" };
    const open = { number: 7, created_at: "2027-01-01T10:00:00Z", lastReason: down.reason, lastNoteAt: "2027-01-01T10:00:00Z" };
    expect(decide({ up: true, reason: "ok" }, null, now)).toEqual({ kind: "none" });
    expect(decide(down, null, now)).toEqual({ kind: "open" });
    expect(decide(down, open, now)).toEqual({ kind: "none" });
    expect(decide({ ...down, reason: "Cloudflare 502: the tunnel is up but the app didn't answer" }, open, now)).toEqual({ kind: "note", why: "changed" });
    expect(decide(down, open, now + 11 * HOUR)).toEqual({ kind: "note", why: "still" });
    expect(decide({ up: true, reason: "ok" }, open, now)).toEqual({ kind: "close" });
  });

  it("says how long it was down in words", () => {
    expect(duration(30_000)).toBe("1 minute");
    expect(duration(3 * HOUR + 20 * 60_000)).toBe("3 hours 20 minutes");
    expect(duration(52 * HOUR)).toBe("2 days 4 hours");
    expect(duration(HOUR)).toBe("1 hour");
  });
});
