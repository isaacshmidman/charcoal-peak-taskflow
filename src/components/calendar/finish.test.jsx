// @ts-nocheck
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { copyFields, openThere } from "@/lib/calendar-move";
import { gapAt, sayLength } from "@/lib/calendar-layout";
import { edgeAt, EDGE_HOLD_MS, useEdgeTurn } from "@/pages/calendar/useEdgeTurn";
import { openingScroll } from "./useHourScroll";
import { HOLD_MS, useHold } from "./useHold";
import { resizedStart } from "./useResizeDuration";
import { canZoom, zoomHours } from "./hours";
import { readPref } from "@/lib/device-prefs";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe("what is between two things", () => {
  const day = [{ startMin: 540, endMin: 600 }, { startMin: 690, endMin: 720 }];
  it("is measured only between them", () => {
    expect(gapAt(day, 630)).toEqual({ start: 600, end: 690 });
    expect(gapAt(day, 555)).toBeNull();
    expect(gapAt(day, 300)).toBeNull();
    expect(gapAt(day, 900)).toBeNull();
    expect(sayLength(90)).toBe("1 hr 30 min");
    expect(sayLength(120)).toBe("2 hr");
    expect(sayLength(15)).toBe("15 min");
  });
});

describe("where the hours open", () => {
  const at = { hourHeight: 60, visible: 300, lead: 10 };
  it("puts now a third of the way down, else an hour before the first thing, else 8", () => {
    expect(openingScroll({ ...at, now: 600, first: 120 })).toBe(10 + 600 - 100);
    expect(openingScroll({ ...at, now: null, first: 13 * 60 })).toBe(12 * 60);
    expect(openingScroll({ ...at, now: null, first: null })).toBe(8 * 60);
  });
});

describe("the hours' height", () => {
  it("steps up and down and stops at the ends", () => {
    zoomHours(1);
    zoomHours(1);
    zoomHours(1);
    expect(readPref("hourSize")).toBe("taller");
    expect(canZoom("taller", 1)).toBe(false);
    zoomHours(-1);
    expect(readPref("hourSize")).toBe("tall");
  });
});

describe("the edges of a week", () => {
  const box = { left: 0, right: 1000, top: 0, bottom: 500 };
  it("turn the page after half a second, and not before", () => {
    expect(edgeAt(10, 100, box)).toBe(-1);
    expect(edgeAt(995, 100, box)).toBe(1);
    expect(edgeAt(500, 100, box)).toBe(0);
    expect(edgeAt(10, 900, box)).toBe(0);
    vi.useFakeTimers();
    const onTurn = vi.fn();
    const area = () => ({ getBoundingClientRect: () => box });
    renderHook(() => useEdgeTurn({ active: true, area, onTurn }));
    act(() => { window.dispatchEvent(new MouseEvent("pointermove", { clientX: 995, clientY: 100 })); });
    act(() => { vi.advanceTimersByTime(EDGE_HOLD_MS - 1); });
    expect(onTurn).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onTurn).toHaveBeenCalledWith(1);
  });
});

describe("holding a block with a finger", () => {
  function Block({ onHold, onClick }) {
    const hold = useHold(onHold);
    return <div {...hold}><button type="button" onClick={onClick}>Block</button></div>;
  }
  const down = (el) => {
    const e = new MouseEvent("pointerdown", { bubbles: true });
    Object.defineProperty(e, "pointerType", { value: "touch" });
    fireEvent(el, e);
  };
  it("chooses it without also opening it; a quick tap only opens", () => {
    vi.useFakeTimers();
    const onHold = vi.fn();
    const onClick = vi.fn();
    render(<Block onHold={onHold} onClick={onClick} />);
    const block = screen.getByRole("button");
    down(block);
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    fireEvent.click(block);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
    down(block);
    fireEvent.pointerUp(block);
    fireEvent.click(block);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("the new start of a block", () => {
  it("snaps to the quarter, stays before the end and in the day", () => {
    const base = { originalStart: 600, endMin: 660, hourHeight: 60 };
    expect(resizedStart({ ...base, deltaY: -31 })).toBe(570);
    expect(resizedStart({ ...base, deltaY: 500 })).toBe(645);
    expect(resizedStart({ ...base, deltaY: -5000 })).toBe(0);
  });
});

describe("another calendar's event", () => {
  it("is opened where it lives", () => {
    expect(openThere({ source_provider: "google", due_date: "2026-12-05" }).url).toBe("https://calendar.google.com/calendar/r/day/2026/12/5");
    expect(openThere({ source_provider: "apple" }).url).toBe("https://www.icloud.com/calendar/");
    expect(openThere({})).toBeNull();
  });

  it("is copied as your own open task, once", () => {
    const copy = copyFields(
      { id: "1", title: "Standup", status: "done", completed_at: "x", task_type: "recurring", recurrence: "weekly", source_provider: "google", due_date: "2026-12-01", tags: ["a"] },
      { due_date: "2026-12-02" },
    );
    expect(copy).toEqual({ title: "Standup", status: "todo", completed_at: "", task_type: "one_time", recurrence: "none", recurrence_days: [], recurrence_end_date: "", due_date: "2026-12-02", tags: ["a"] });
  });
});
