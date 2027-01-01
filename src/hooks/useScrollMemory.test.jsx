import { act, cleanup, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScrollMemory } from "@/hooks/useScrollMemory";

const show = () => renderHook(() => useScrollMemory(), { wrapper: MemoryRouter });
const leave = () => act(() => { window.dispatchEvent(new Event("blur")); });
const back = () => act(() => { window.dispatchEvent(new Event("focus")); });

describe("a new day's first look", () => {
  const scrollTo = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1, 23, 30) });
    window.scrollTo = scrollTo;
    document.body.innerHTML = '<main id="page"><div id="list"><div data-row-id="1"></div></div></main>';
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); document.body.innerHTML = ""; });

  it("goes to the top of the page and of its lists", () => {
    show();
    scrollTo.mockClear();
    document.getElementById("list").scrollTop = 300;
    leave();
    vi.setSystemTime(new Date(2027, 0, 2, 8, 0));
    back();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.getElementById("list").scrollTop).toBe(0);
  });

  it("stays put on the same day, and after a glance away at midnight", () => {
    show();
    scrollTo.mockClear();
    leave();
    back();
    vi.setSystemTime(new Date(2027, 0, 1, 23, 59));
    leave();
    vi.setSystemTime(new Date(2027, 0, 2, 0, 1));
    back();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
