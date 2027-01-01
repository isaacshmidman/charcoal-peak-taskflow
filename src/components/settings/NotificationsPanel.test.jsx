import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const sendTest = vi.fn(async () => ({ sent: 1, failed: 0 }));
vi.mock("@/api/apiClient", () => ({
  apiClient: { notifications: { getSettings: async () => ({ available: true, settings: { enabled: true } }), sendTest } },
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
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send me a test" })); });
    expect(sendTest).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("If nothing shows");
  });

  it("gives the browser's own steps when blocked", async () => {
    vi.stubGlobal("navigator", { onLine: true, userAgent: "Mozilla/5.0 Firefox/130.0", serviceWorker: {} });
    await open("denied");
    screen.getByText(/In Firefox:/);
  });
});
