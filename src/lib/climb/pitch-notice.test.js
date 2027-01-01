// @ts-nocheck
import { renderHook } from "@testing-library/react";
import { endPitch, startPitch } from "./pitch";
import { usePitchNotice } from "./pitch-notice";

describe("the end of the clock", () => {
  const shown = [];
  class Note { static permission = "granted"; constructor(title) { shown.push(title); } }
  beforeEach(() => { vi.useFakeTimers(); shown.length = 0; localStorage.clear(); vi.stubGlobal("Notification", Note); });
  afterEach(() => { endPitch(); vi.useRealTimers(); vi.unstubAllGlobals(); Note.permission = "granted"; });

  it("is told once, when it comes", async () => {
    startPitch({ id: "1", title: "Report" }, 25);
    const first = renderHook(() => usePitchNotice());
    await vi.advanceTimersByTimeAsync(24 * 60_000);
    expect(shown).toEqual([]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(shown).toEqual(["That's your 25 minutes on \u201cReport\u201d"]);
    // A reload, or a second tab, doesn't say it again.
    first.unmount();
    renderHook(() => usePitchNotice());
    await vi.advanceTimersByTimeAsync(1000);
    expect(shown).toHaveLength(1);
  });

  it("says nothing where notifications are not allowed", async () => {
    Note.permission = "default";
    startPitch({ id: "1", title: "Report" }, 15);
    renderHook(() => usePitchNotice());
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    expect(shown).toEqual([]);
  });
});
