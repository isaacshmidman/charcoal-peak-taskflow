import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const disconnect = vi.fn(async () => {});
vi.mock("@/hooks/useIntegrations", () => ({
  useIntegrations: () => ({ integrations: [{ id: "i1", provider: "google", status: "active" }], disconnect }),
}));
vi.mock("@/hooks/useBilling", () => ({ useBilling: () => ({ isBasic: false }) }));
vi.mock("./ConfigureCalendarsModal", () => ({ default: () => null }));
vi.mock("./ConnectAppleModal", () => ({ default: () => null }));

const { default: IntegrationsPanel } = await import("./IntegrationsPanel");

describe("disconnecting a calendar", () => {
  it("asks in the app's own dialog first", () => {
    render(<MemoryRouter><IntegrationsPanel /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Google Calendar" }));
    expect(screen.getByRole("alertdialog").textContent).toContain("Your Zephyrly tasks stay");
    expect(disconnect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(disconnect).toHaveBeenCalledWith("i1");
  });
});
