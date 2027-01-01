// @ts-nocheck
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import CampHours from "./CampHours";

const slot = document.body.appendChild(document.createElement("div"));
vi.mock("./usePanelSlot", () => ({ usePanelSlot: () => slot }));
vi.mock("@/api/apiClient", () => ({ apiClient: { entities: { Task: { list: () => Promise.resolve([]) } } } }));
vi.mock("@/components/day/DayColumn", () => ({ DayStrip: () => <div data-testid="strip" />, stripHeight: () => 300 }));
vi.mock("@/components/tasks/useTaskDialogs", () => ({ useTaskDialogs: () => ({ edit: vi.fn(), dialogs: null }) }));
vi.mock("@/hooks/useCalendarOrder", () => ({ useCalendarOrderState: () => ({ hidden: new Set() }) }));
vi.mock("@/hooks/useMedia", () => ({ useMedia: () => false }));

const camp = () => render(<QueryClientProvider client={new QueryClient()}><CampHours /></QueryClientProvider>);

describe("tomorrow's hours at camp", () => {
  beforeEach(() => localStorage.clear());

  it("fold to their heading, and stay as they were left", () => {
    const first = camp();
    const heading = () => screen.getByRole("button", { name: /^Tomorrow, / });
    expect(screen.getByTestId("strip")).toBeTruthy();
    fireEvent.click(heading());
    expect(screen.queryByTestId("strip")).toBeNull();
    first.unmount();
    camp();
    expect(heading().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("strip")).toBeNull();
    fireEvent.click(heading());
    expect(screen.getByTestId("strip")).toBeTruthy();
  });
});
