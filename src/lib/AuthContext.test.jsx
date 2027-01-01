// @ts-nocheck
import { describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";

const refused = Object.assign(new Error("Wrong email or password."), { status: 401 });
vi.mock("@/api/apiClient", () => ({
  apiClient: {
    setToken: () => {},
    getPublicSettings: async () => ({}),
    auth: {
      me: async () => { throw Object.assign(new Error("Signed out"), { status: 401 }); },
      loginWithEmailPassword: async () => { throw refused; },
    },
  },
}));

const { AuthProvider, useAuth } = await import("./AuthContext");

describe("a wrong password", () => {
  it("never puts the app behind its loading screen, so the sign-in page keeps its words", async () => {
    let auth;
    const seen = [];
    const Watch = () => {
      auth = useAuth();
      seen.push(auth.isLoadingAuth);
      return null;
    };
    await act(async () => { render(<AuthProvider><Watch /></AuthProvider>); });
    seen.length = 0;
    await act(async () => { await auth.loginWithEmailPassword("a@b.co", "no").catch(() => {}); });
    expect(seen).not.toContain(true);
    expect(auth.authError.type).toBe("auth_required");
  });
});
