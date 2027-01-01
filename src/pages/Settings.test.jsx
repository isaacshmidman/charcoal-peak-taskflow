import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";

// Only the addresses are under test: every page inside Settings is a stand-in.
const screenIs = vi.hoisted(() => ({ wide: false }));
const stand = vi.hoisted(() => (name) => () => ({ default: () => name + " page" }));
vi.mock("@/lib/AuthContext", () => ({ useAuth: () => ({ user: { email: "a@b.co" }, logout: vi.fn(), appPublicSettings: { support_email: "help@example.com" } }) }));
vi.mock("@/hooks/useBilling", () => ({ useBilling: () => ({ isPlus: false }) }));
vi.mock("@/hooks/useWide", () => ({ useWide: () => screenIs.wide }));
vi.mock("@/components/PageHeader", () => ({ default: ({ title, back, backLabel }) => <header><h1>{title}</h1>{back && <button onClick={back}>{backLabel}</button>}</header> }));
vi.mock("@/components/company/Company", () => ({ default: () => null }));
vi.mock("@/components/sky/Scene", () => ({ Journey: () => null, Ridge: () => null }));
vi.mock("@/components/sky/Picture", () => ({ default: ({ children }) => <aside>{children}</aside> }));
vi.mock("@/components/settings/ThemeCards", stand("theme cards"));
vi.mock("@/components/settings/QuickThemeToggle", stand("theme toggle"));
vi.mock("@/components/settings/QuickNotificationsToggle", stand("notifications toggle"));
vi.mock("@/components/settings/PrioritiesSection", stand("priorities"));
vi.mock("@/components/settings/TagsSection", stand("tags"));
vi.mock("@/components/settings/DefaultsSection", stand("appearance"));

const { default: Settings } = await import("./Settings");

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));
const open = async (address) => {
  window.history.pushState(null, "", "/Today");
  window.history.pushState(null, "", address);
  render(<BrowserRouter><Settings /></BrowserRouter>);
  await settle();
};
const address = () => window.location.pathname + window.location.search;
const back = async () => { window.history.back(); await settle(); };

describe("Settings addresses", () => {
  it("opening a section is a step, and Back returns to the list", async () => {
    window.scrollTo = vi.fn();
    await open("/Settings");
    fireEvent.click(screen.getByRole("button", { name: /^Appearance/ }));
    await settle();
    expect(address()).toBe("/Settings?section=appearance");
    screen.getByText(/appearance page/);
    await back();
    expect(address()).toBe("/Settings");
    await back();
    expect(address()).toBe("/Today");
  });

  it("puts the list behind a section reached from a link", async () => {
    window.scrollTo = vi.fn();
    await open("/Settings?section=tasks");
    screen.getByText(/tags page/);
    fireEvent.click(screen.getByRole("button", { name: "Back to Settings" }));
    await settle();
    expect(address()).toBe("/Settings");
    expect(screen.getByRole("link", { name: "Help" }).getAttribute("href")).toBe("mailto:help@example.com");
    await back();
    expect(address()).toBe("/Today");
  });
});

describe("Settings on a wide screen", () => {
  it("keeps the search over the list, and a section needs no back arrow", async () => {
    screenIs.wide = true;
    window.scrollTo = vi.fn();
    await open("/Settings?section=tasks");
    expect(screen.queryByRole("button", { name: "Back to Settings" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search settings" }), { target: { value: "clock" } });
    await settle();
    fireEvent.click(screen.getByRole("button", { name: /^Clock/ }));
    await settle();
    expect(address()).toBe("/Settings?section=appearance&part=set-clock&q=clock");
    screen.getByRole("button", { name: /^Clock/ });
    await back();
    expect(window.location.pathname + window.location.search).toMatch(/^\/Settings(\?q=clock)?$/);
    screenIs.wide = false;
  });
});
