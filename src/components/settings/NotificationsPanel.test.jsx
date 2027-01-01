import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const sendTest = vi.fn(async () => ({ sent: 1, failed: 0 }));
let enabled = true;
vi.mock("@/api/apiClient", () => ({
  apiClient: { notifications: { getSettings: async () => ({ available: true, settings: { enabled } }), sendTest } },
}));
vi.mock("@/hooks/useIntegrations", () => ({ useIntegrationsConnected: () => false }));
vi.mock("@/lib/notifications", async (real) => ({
  ...(await real()),
  isPushSupported: () => true,
  getCurrentPushSubscription: async () => ({ endpoint: "x" }),
}));

const { default: NotificationsPanel } = await import("./NotificationsPanel");

const open = async (permission) => {
  vi.stubGlobal("Notification", { permission });
  render(<QueryClientProvider client={new QueryClient()}><NotificationsPanel /></QueryClientProvider>);
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
};

afterEach(() => vi.unstubAllGlobals());

describe("reminders on this device", () => {
  it("sends a test and says what to check", async () => {
    await open("granted");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send a test to all your devices" })); });
    expect(sendTest).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("Sent to 1 device.");
  });

  it("shows what a reminder is like while they are off", async () => {
    enabled = false;
    await open("granted");
    expect(screen.getByTestId("reminder-picture").textContent).toContain("you'd be told about");
    expect(screen.queryByRole("button", { name: "Send a test to all your devices" })).toBeNull();
    enabled = true;
  });

  it("gives the browser's own steps when blocked", async () => {
    vi.stubGlobal("navigator", { onLine: true, userAgent: "Mozilla/5.0 Firefox/130.0", serviceWorker: {} });
    await open("denied");
    screen.getByText(/In Firefox:/);
  });
});
