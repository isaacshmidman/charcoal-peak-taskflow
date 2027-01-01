// @ts-nocheck
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const server = vi.hoisted(() => ({ settings: { auth_providers: { email_password: true } }, signIn: null }));
vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({ loginWithEmailPassword: server.signIn, appPublicSettings: server.settings, checkAppState: () => {} }),
  wasLoggedOut: () => true,
  wasSignedOut: () => false,
}));
vi.mock("@/hooks/useWide", () => ({ useWide: () => false }));
vi.mock("@/components/company/Company", () => ({ default: () => null }));
vi.mock("@/components/sky/Outdoors", () => ({ NEAREST: {}, OpenSky: () => null, Wordmark: () => null }));
vi.mock("@/components/sky/Scene", () => ({ Ridge: () => null }));

const { default: Login } = await import("./Login");

const show = () => render(<MemoryRouter><Login /></MemoryRouter>);

describe("the sign-in page", () => {
  it("greets someone who logged out, and with no support address says whom to ask", () => {
    show();
    screen.getByText("You're logged out. Nothing of yours is left on this device.");
    expect(screen.getByText(/Can't get in\?/).textContent).toBe("Can't get in? Ask whoever gave you this account.");
  });

  it("hides a shown password on Sign in, and on leaving the page", async () => {
    server.signIn = vi.fn(() => new Promise(() => {}));
    show();
    const password = screen.getByTestId("login-password");
    fireEvent.change(screen.getByTestId("login-email"), { target: { value: "a@b.co" } });
    fireEvent.change(password, { target: { value: "secret" } });
    const reveal = () => fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    reveal();
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    expect(password.type).toBe("password");
    reveal();
    expect(password.type).toBe("text");
    fireEvent.click(screen.getByTestId("login-submit"));
    expect(password.type).toBe("password");
  });

  it("keeps a wrong password, selected, so one key replaces it", async () => {
    server.signIn = vi.fn(async () => { throw new Error("Wrong email or password."); });
    show();
    const password = screen.getByTestId("login-password");
    fireEvent.change(screen.getByTestId("login-email"), { target: { value: "a@b.co" } });
    fireEvent.change(password, { target: { value: "wrong" } });
    await act(async () => { fireEvent.click(screen.getByTestId("login-submit")); });
    screen.getByText("Wrong email or password.");
    expect(password.value).toBe("wrong");
    expect(document.activeElement).toBe(password);
    expect([password.selectionStart, password.selectionEnd]).toEqual([0, 5]);
    expect(screen.getByTestId("login-submit").disabled).toBe(false);
  });
});
