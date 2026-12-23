// @ts-nocheck
import { act, renderHook } from "@testing-library/react";
import { minutesOf } from "@/lib/sun";
import { gloomNow, holdSky, letSkyGo, openDay, setGloom, skyNow, useSky } from "./useSky";

const real = () => minutesOf(new Date());

describe("holding the sun", () => {
  afterEach(() => { act(() => letSkyGo({ at: "once" })); localStorage.clear(); });

  it("takes the light with it, and says what time it really is", () => {
    const { result } = renderHook(useSky);
    expect(result.current.held).toBe(false);
    act(() => holdSky(3 * 60));
    expect(result.current).toMatchObject({ minutes: 180, held: true, up: false, part: "night" });
    expect(Math.abs(result.current.real - real())).toBeLessThan(2);
    expect(document.documentElement.dataset.sun).toBe("down");
    act(() => holdSky(12 * 60));
    expect(document.documentElement.dataset.sun).toBe("up");
  });

  it("stays within the day, and comes back when it is let go", async () => {
    act(() => holdSky(5000));
    expect(skyNow().minutes).toBe(1439);
    act(() => holdSky(-20));
    expect(skyNow().minutes).toBe(0);
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    act(() => letSkyGo());
    act(() => vi.advanceTimersByTime(300));
    expect(skyNow().held).toBe(true);
    act(() => vi.advanceTimersByTime(3000));
    expect(skyNow().held).toBe(false);
    expect(Math.abs(skyNow().minutes - real())).toBeLessThan(2);
    vi.useRealTimers();
  });

  it("begins a day once, and not before the sun is up", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 16, 15, 0));
    act(() => { holdSky(900); letSkyGo({ at: "once" }); });
    act(() => openDay());
    expect(skyNow()).toMatchObject({ held: true, opening: true, up: false, real: 900 });
    act(() => vi.advanceTimersByTime(4000));
    expect(skyNow()).toMatchObject({ held: false, opening: false, minutes: 900 });
    act(() => openDay());
    expect(skyNow().held).toBe(false);
    vi.setSystemTime(new Date(2026, 5, 17, 3, 0));
    act(() => { holdSky(900); letSkyGo({ at: "once" }); });
    act(() => openDay());
    expect(skyNow().held).toBe(false);
    vi.useRealTimers();
  });

  it("lets the weather gather, unless it is turned off", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    setGloom(3);
    vi.advanceTimersByTime(2500);
    expect(gloomNow()).toBe(1);
    localStorage.setItem("airHidden", "true");
    expect(gloomNow()).toBe(0);
    localStorage.clear();
    setGloom(0);
    vi.advanceTimersByTime(2500);
    expect(gloomNow()).toBe(0);
    vi.useRealTimers();
  });
});
