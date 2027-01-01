import { act, renderHook } from "@testing-library/react";
import { endPitch, rest, startPitch } from "./pitch";
import { useStayAwake } from "./wake";

const release = vi.fn(() => Promise.resolve());
const request = vi.fn(() => Promise.resolve({ released: false, release }));

beforeEach(() => {
  vi.useFakeTimers();
  request.mockClear();
  release.mockClear();
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
});
afterEach(() => {
  act(() => endPitch());
  vi.useRealTimers();
});

describe("the screen stays awake", () => {
  it("while the clock runs, and no longer", async () => {
    renderHook(() => useStayAwake());
    expect(request).not.toHaveBeenCalled();

    await act(async () => startPitch({ id: "a", title: "Report" }, 25));
    expect(request).toHaveBeenCalledWith("screen");

    await act(async () => rest());
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("lets it sleep once the time is up", async () => {
    renderHook(() => useStayAwake());
    await act(async () => startPitch({ id: "a", title: "Report" }, 15));
    await act(async () => { vi.advanceTimersByTime(15 * 60_000 + 100); });
    expect(release).toHaveBeenCalledTimes(1);
  });
});
