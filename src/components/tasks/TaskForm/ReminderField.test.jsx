import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReminderField, { describeDefaultReminder, reminderFits } from "./ReminderField";

/** @type {any} */
let serverSettings = { enabled: true, timedOffsetMinutes: -10, allDayEnabled: true, allDayTime: "9:00AM" };
const sent = vi.fn();
vi.mock("@/api/apiClient", () => ({
  apiClient: {
    notifications: {
      getSettings: async () => ({ settings: serverSettings, available: true, vapidPublicKey: "abc" }),
      subscribe: async (/** @type {any} */ s) => sent("subscribe", s),
      updateSettings: async (/** @type {any} */ s) => { sent("save", s); return { settings: s }; },
    },
  },
}));
vi.mock("@/lib/notifications", async (real) => ({
  ...(await real()),
  isPushSupported: () => "Notification" in window,
  subscribeCurrentDevice: async () => ({ endpoint: "https://push.example/1" }),
}));

/** @param {{ initial: any, onForm?: (form: any) => void, extra?: any }} props */
function Harness({ initial, onForm, extra = {} }) {
  const [form, setForm] = useState(initial);
  onForm?.(form);
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ReminderField form={form} setForm={setForm} {...extra} />
    </QueryClientProvider>
  );
}

describe("describeDefaultReminder", () => {
  const base = { enabled: true, timedOffsetMinutes: -10, allDayEnabled: true, allDayTime: "9:00AM" };
  it("names what Default means for this task", () => {
    expect(describeDefaultReminder(base, true)).toBe("10 min before");
    expect(describeDefaultReminder({ ...base, timedOffsetMinutes: 0 }, true)).toBe("at start");
    expect(describeDefaultReminder({ ...base, timedOffsetMinutes: -60 }, true)).toBe("1 hour before");
    expect(describeDefaultReminder({ ...base, timedOffsetMinutes: -2880 }, true)).toBe("2 days before");
    expect(describeDefaultReminder(base, false)).toBe("at 9:00 AM");
    expect(describeDefaultReminder({ ...base, allDayEnabled: false }, false)).toBe("none");
    expect(describeDefaultReminder({ ...base, enabled: false }, true)).toBe("reminders off");
  });
});

describe("reminderFits", () => {
  it("matches offsets to timed tasks and times of day to all-day ones", () => {
    expect(reminderFits("before:15", true)).toBe(true);
    expect(reminderFits("before:15", false)).toBe(false);
    expect(reminderFits("at:8:00AM", false)).toBe(true);
    expect(reminderFits("at:8:00AM", true)).toBe(false);
    expect(reminderFits("none", true)).toBe(true);
    expect(reminderFits("", false)).toBe(true);
  });
});

describe("ReminderField", () => {
  it("shows the account default for a timed task", async () => {
    serverSettings = { enabled: true, timedOffsetMinutes: -10, allDayEnabled: true, allDayTime: "9:00AM" };
    render(<Harness initial={{ due_date: "2026-09-30", task_time: "2:00PM", reminder: "" }} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Reminder" }).textContent).toContain("Default (10 min before)"));
  });

  it("drops an offset that no longer fits once the task becomes all-day", async () => {
    /** @type {any} */
    let latest = null;
    render(<Harness initial={{ due_date: "2026-09-30", task_time: "", reminder: "before:30" }} onForm={(f) => { latest = f; }} />);
    await waitFor(() => expect(latest.reminder).toBe(""));
  });

  it("offers a time of day for an all-day task set to one", async () => {
    render(<Harness initial={{ due_date: "2026-09-30", task_time: "", reminder: "at:7:30AM" }} />);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Reminder" }).textContent).toContain("At a time"));
    expect(screen.getByText(/7:30 AM/)).toBeTruthy();
  });

  it("says so when notifications are off", async () => {
    serverSettings = { enabled: false };
    render(<Harness initial={{ due_date: "2026-09-30", task_time: "2:00PM", reminder: "" }} />);
    expect(await screen.findByText(/Notifications are off/)).toBeTruthy();
  });

  it("with reminders off says Off, with the way to turn them on", async () => {
    serverSettings = { enabled: false };
    const onTurnOn = vi.fn();
    render(<Harness initial={{ due_date: "2026-09-30", task_time: "2:00PM", reminder: "" }} extra={{ onTurnOn }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Turn on reminders" }));
    expect(screen.getByText("Off")).toBeTruthy();
    expect(onTurnOn).toHaveBeenCalled();
  });
});

describe("turning reminders on from the form", () => {
  const asked = async (/** @type {NotificationPermission} */ answer) => {
    sent.mockClear();
    serverSettings = { enabled: false };
    const request = vi.fn(async () => answer);
    vi.stubGlobal("Notification", { permission: "default", requestPermission: request });
    const toSettings = vi.fn();
    render(<Harness initial={{ due_date: "2026-09-30", task_time: "2:00PM", reminder: "" }} extra={{ onTurnOn: toSettings }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Turn on reminders" }));
    await waitFor(() => expect(request).toHaveBeenCalled());
    return toSettings;
  };

  it("asks the browser right there, and stays", async () => {
    const toSettings = await asked("granted");
    expect(await screen.findByRole("combobox", { name: "Reminder" })).toBeTruthy();
    expect(sent.mock.calls.map((c) => c[0])).toEqual(["subscribe", "save"]);
    expect(sent.mock.calls[1][1]).toMatchObject({ enabled: true });
    expect(toSettings).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("goes to Settings only when the browser says no", async () => {
    const toSettings = await asked("denied");
    await waitFor(() => expect(toSettings).toHaveBeenCalled());
    expect(sent).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("the reminder used last", () => {
  it("is offered first, and remembered when chosen", async () => {
    window.localStorage.setItem("lastReminder", JSON.stringify({ timed: "before:10" }));
    const seen = vi.fn();
    render(<Harness initial={{ task_time: "9:00AM", reminder: "" }} onForm={seen} />);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Reminder" }), { key: "ArrowDown" });
    const options = await screen.findAllByRole("option");
    expect(options[0].textContent).toBe("10 minutes before, as last time");
    expect(options.filter((o) => o.textContent.startsWith("10 minutes"))).toHaveLength(1);
    fireEvent.keyDown(options[0], { key: "Enter" });
    await waitFor(() => expect(seen).toHaveBeenLastCalledWith(expect.objectContaining({ reminder: "before:10" })));
    window.localStorage.clear();
  });
});
