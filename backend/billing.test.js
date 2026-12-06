// @ts-nocheck
/* @vitest-environment node */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "./db.js";
import { planOf, revokePlus } from "./plans.js";
import { STRIPE_API_VERSION, applyPaidSession, handleStripeEvent, startCheckout, taxAddedAtCheckout, verifyWebhook } from "./billing.js";

const SECRET = "whsec_test_secret";
const config = { appId: "test-app", appName: "Test", deletedTaskRetentionDays: 7, publicAppUrl: "https://zephyrly.app", stripeSecretKey: "rk_test_x", stripeWebhookSecret: SECRET, stripePriceId: "price_plus" };
let dir;
let db;

const addUser = (id) =>
  db
    .prepare(`INSERT INTO users (id, app_id, full_name, email, role, auth_provider, preferences_json, created_date, updated_date) VALUES (?, 'test-app', '', ?, 'user', 'google', '{}', ?, ?)`)
    .run(id, `${id}@example.com`, new Date().toISOString(), new Date().toISOString());
const who = (userId) => ({ appId: "test-app", userId });
const sign = (body, { secret = SECRET, t = Math.floor(Date.now() / 1000) } = {}) =>
  `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
const paidSession = (overrides = {}) => ({
  id: "cs_test_a1b2c3d4e5f6g7h8",
  mode: "payment",
  payment_status: "paid",
  client_reference_id: "user_buyer",
  metadata: { app_id: "test-app", user_id: "user_buyer" },
  payment_intent: "pi_123",
  amount_total: 900,
  currency: "usd",
  line_items: { data: [{ price: { id: "price_plus" }, quantity: 1 }] },
  ...overrides,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "billing-test-"));
  db = createDatabase({ ...config, dbFile: join(dir, "t.sqlite") });
  addUser("user_buyer");
  addUser("user_other");
});

afterEach(() => {
  vi.restoreAllMocks();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("webhook signatures", () => {
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });

  it("accept only our secret, the exact body, within five minutes", () => {
    // One clock reading for signing and checking: reading it twice let the
    // second tick over between them, so "301 seconds ahead" became 300 —
    // inside the limit — and the test failed now and then (in CI, 2026-12-06).
    const now = Math.floor(Date.now() / 1000);
    expect(verifyWebhook(body, sign(body, { t: now }), SECRET, now).id).toBe("evt_1");
    // Stripe may send several signatures while a secret is being rolled.
    expect(verifyWebhook(body, `${sign(body, { t: now })},v1=${"0".repeat(64)}`, SECRET, now).id).toBe("evt_1");
    // Right at the limit still counts.
    expect(verifyWebhook(body, sign(body, { t: now - 300 }), SECRET, now).id).toBe("evt_1");
    for (const [header, raw] of [
      [sign(body, { secret: "whsec_someone_else", t: now }), body],
      [sign(body, { t: now }), body.replace("evt_1", "evt_2")],
      [sign(body, { t: now - 301 }), body],
      [sign(body, { t: now + 301 }), body],
      ["", body],
      ["t=123", body],
      ["v1=abc", body],
    ]) {
      expect(() => verifyWebhook(raw, header, SECRET, now)).toThrow("Webhook signature doesn't check out.");
    }
  });
});

describe("granting Plus for a payment", () => {
  it("only for a paid session with exactly our price, for a real account of this app", () => {
    for (const [session, why] of [
      [paidSession({ payment_status: "unpaid" }), "not paid yet"],
      [paidSession({ mode: "subscription" }), "not a payment"],
      [paidSession({ line_items: { data: [{ price: { id: "price_cheaper" }, quantity: 1 }] } }), "not our price"],
      [paidSession({ line_items: { data: [{ price: { id: "price_plus" }, quantity: 2 }] } }), "not our price"],
      [paidSession({ line_items: { data: [] } }), "not our price"],
      [paidSession({ metadata: { app_id: "another-app" } }), "another app"],
      [paidSession({ client_reference_id: "user_nobody" }), "no such account"],
      [paidSession({ client_reference_id: "" }), "another account"],
    ]) {
      expect(applyPaidSession(db, config, session)).toEqual({ granted: false, why });
    }
    expect(planOf(db, who("user_buyer"))).toBe("basic");

    // Back from Checkout, the session must be the signed-in account's own.
    expect(applyPaidSession(db, config, paidSession(), { expectUserId: "user_other" })).toEqual({ granted: false, why: "another account" });
    expect(applyPaidSession(db, config, paidSession()).granted).toBe(true);
    expect(planOf(db, who("user_buyer"))).toBe("plus");
    expect(planOf(db, who("user_other"))).toBe("basic");
    // Twice is once.
    applyPaidSession(db, config, paidSession());
    expect(db.prepare(`SELECT COUNT(*) AS n FROM entitlements WHERE user_id = 'user_buyer'`).get().n).toBe(1);
    expect(db.prepare(`SELECT source, amount_total, currency, stripe_payment_intent FROM entitlements WHERE user_id = 'user_buyer'`).get()).toEqual({
      source: "stripe",
      amount_total: 900,
      currency: "usd",
      stripe_payment_intent: "pi_123",
    });
  });

  it("a promotion code for the whole price counts; nothing to pay on a price that isn't zero doesn't", () => {
    expect(applyPaidSession(db, config, paidSession({ payment_status: "no_payment_required", amount_total: 900 }))).toEqual({ granted: false, why: "not paid yet" });
    expect(planOf(db, who("user_buyer"))).toBe("basic");
    expect(applyPaidSession(db, config, paidSession({ payment_status: "no_payment_required", amount_total: 0, payment_intent: null })).granted).toBe(true);
    expect(planOf(db, who("user_buyer"))).toBe("plus");
  });

  it("a session whose Plus was taken back can't bring it back", () => {
    applyPaidSession(db, config, paidSession());
    revokePlus(db, { ...who("user_buyer"), reason: "owner" });
    expect(applyPaidSession(db, config, paidSession())).toEqual({ granted: false, why: "taken back" });
    expect(planOf(db, who("user_buyer"))).toBe("basic");
    // A new purchase is a new session, and counts.
    expect(applyPaidSession(db, config, paidSession({ id: "cs_test_second_purchase", payment_intent: "pi_456" })).granted).toBe(true);
  });
});

describe("starting Checkout", () => {
  let sent;
  const reply = { url: "https://checkout.stripe.com/c/pay/cs_test_new" };
  beforeEach(() => {
    sent = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      sent.push({ url: String(url), headers: init.headers, body: new URLSearchParams(init.body) });
      return new Response(JSON.stringify({ id: "cs_test_new", ...reply }), { status: 200 });
    });
  });
  const start = (extra = {}) => startCheckout(db, { ...config, ...extra }, { appId: "test-app", user: { id: "user_buyer", email: "buyer@example.com" } });
  const keys = (body) => [...body.keys()].filter((k) => /^(automatic_tax|invoice_creation|managed_payments)/.test(k));

  it("pins the API version and adds tax or invoices only when the server is set to", async () => {
    await start();
    expect(sent[0].headers["Stripe-Version"]).toBe(STRIPE_API_VERSION);
    expect(keys(sent[0].body)).toEqual([]);

    await start({ stripeTax: "automatic", stripeInvoices: true });
    expect(sent[1].body.get("automatic_tax[enabled]")).toBe("true");
    expect(sent[1].body.get("invoice_creation[enabled]")).toBe("true");

    // Managed Payments works both out itself, and refuses sessions that ask.
    await start({ stripeTax: "managed", stripeInvoices: true });
    expect(keys(sent[2].body)).toEqual(["managed_payments[enabled]"]);
    expect(sent[2].body.get("managed_payments[enabled]")).toBe("true");
    // Still our price, for this account.
    expect(sent[2].body.get("line_items[0][price]")).toBe("price_plus");
    expect(sent[2].body.get("client_reference_id")).toBe("user_buyer");
  });

  it("only ever sends the buyer to a Stripe page", async () => {
    reply.url = "https://checkout.stripe.com.example.net/c/pay/cs_test_new";
    await expect(start()).rejects.toMatchObject({ status: 502 });
    reply.url = "https://checkout.stripe.com/c/pay/cs_test_new";
    await expect(start()).resolves.toEqual({ url: reply.url });
  });

  it("says tax may be added unless the price includes it", () => {
    const price = (taxBehavior) => ({ taxBehavior });
    expect(taxAddedAtCheckout({ ...config, stripeTax: "off" }, price("exclusive"))).toBe(false);
    expect(taxAddedAtCheckout({ ...config, stripeTax: "automatic" }, price("exclusive"))).toBe(true);
    expect(taxAddedAtCheckout({ ...config, stripeTax: "managed" }, price("unspecified"))).toBe(true);
    expect(taxAddedAtCheckout({ ...config, stripeTax: "managed" }, price("inclusive"))).toBe(false);
    expect(taxAddedAtCheckout({ ...config, stripeTax: "managed" }, null)).toBe(false);
  });
});

describe("Stripe events", () => {
  const stripeSays = (session) =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      expect(String(url)).toBe("https://api.stripe.com/v1/checkout/sessions/cs_test_a1b2c3d4e5f6g7h8?expand%5B0%5D=line_items");
      expect(init.headers.Authorization).toBe("Bearer rk_test_x");
      return new Response(JSON.stringify(session), { status: 200 });
    });

  it("a completed checkout grants Plus from Stripe's own copy of the session, once", async () => {
    const fetchSpy = stripeSays(paidSession());
    // The event's copy is trimmed (and could be anything): only its id is used.
    const event = { id: "evt_paid", type: "checkout.session.completed", data: { object: { id: "cs_test_a1b2c3d4e5f6g7h8", payment_status: "paid" } } };
    await handleStripeEvent(db, config, event);
    expect(planOf(db, who("user_buyer"))).toBe("plus");
    expect(await handleStripeEvent(db, config, event)).toEqual({ handled: false, repeat: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("a session Stripe says isn't paid grants nothing", async () => {
    stripeSays(paidSession({ payment_status: "unpaid" }));
    await handleStripeEvent(db, config, { id: "evt_unpaid", type: "checkout.session.completed", data: { object: { id: "cs_test_a1b2c3d4e5f6g7h8" } } });
    expect(planOf(db, who("user_buyer"))).toBe("basic");
  });

  it("a full refund or a chargeback takes Plus back; a dispute won gives it back", async () => {
    applyPaidSession(db, config, paidSession());
    await handleStripeEvent(db, config, { id: "evt_part", type: "charge.refunded", data: { object: { refunded: false, payment_intent: "pi_123" } } });
    expect(planOf(db, who("user_buyer"))).toBe("plus");
    await handleStripeEvent(db, config, { id: "evt_dispute", type: "charge.dispute.created", data: { object: { payment_intent: "pi_123" } } });
    expect(planOf(db, who("user_buyer"))).toBe("basic");
    await handleStripeEvent(db, config, { id: "evt_won", type: "charge.dispute.closed", data: { object: { status: "won", payment_intent: "pi_123" } } });
    expect(planOf(db, who("user_buyer"))).toBe("plus");
    await handleStripeEvent(db, config, { id: "evt_refund", type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_123" } } });
    expect(planOf(db, who("user_buyer"))).toBe("basic");
    // A dispute won after a refund doesn't bring it back.
    await handleStripeEvent(db, config, { id: "evt_won2", type: "charge.dispute.closed", data: { object: { status: "won", payment_intent: "pi_123" } } });
    expect(planOf(db, who("user_buyer"))).toBe("basic");
  });

  it("Stripe can tell of a refund or chargeback before the purchase: it still doesn't count", async () => {
    stripeSays(paidSession());
    const completed = { id: "evt_late", type: "checkout.session.completed", data: { object: { id: "cs_test_a1b2c3d4e5f6g7h8" } } };
    await handleStripeEvent(db, config, { id: "evt_early_refund", type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_123" } } });
    await handleStripeEvent(db, config, completed);
    expect(planOf(db, who("user_buyer"))).toBe("basic");
    // Coming back from Checkout doesn't get round it either.
    expect(applyPaidSession(db, config, paidSession(), { expectUserId: "user_buyer" })).toEqual({ granted: false, why: "refunded or disputed" });
  });

  it("a chargeback heard of first holds Plus back until the dispute is won", async () => {
    await handleStripeEvent(db, config, { id: "evt_early_dispute", type: "charge.dispute.created", data: { object: { payment_intent: "pi_123" } } });
    expect(applyPaidSession(db, config, paidSession()).granted).toBe(false);
    await handleStripeEvent(db, config, { id: "evt_won_first", type: "charge.dispute.closed", data: { object: { status: "won", payment_intent: "pi_123" } } });
    expect(applyPaidSession(db, config, paidSession()).granted).toBe(true);
    expect(planOf(db, who("user_buyer"))).toBe("plus");
  });

  it("a founding member's or a gift's Plus isn't touched by someone else's payment events", async () => {
    const { grantPlus } = await import("./plans.js");
    grantPlus(db, { ...who("user_other"), source: "gift" });
    await handleStripeEvent(db, config, { id: "evt_x", type: "charge.dispute.created", data: { object: { payment_intent: "pi_999" } } });
    expect(planOf(db, who("user_other"))).toBe("plus");
  });
});
