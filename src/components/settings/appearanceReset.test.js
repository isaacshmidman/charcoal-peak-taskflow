// @ts-nocheck
import { beforeEach, describe, expect, it, vi } from "vitest";
import { putAppearanceBack } from "./appearanceReset";

beforeEach(() => window.localStorage.clear());

describe("putting Appearance back to how it came", () => {
  it("forgets every choice, and Undo has them all again", () => {
    const chosen = { "pref:clock": "24", "pref:doneSound": "on", gettingAround: "links", navOrder: '["/Notes"]' };
    for (const [key, value] of Object.entries(chosen)) window.localStorage.setItem(key, value);
    const setAppearance = vi.fn();
    const undo = putAppearanceBack({ appearance: "dark", setAppearance });
    for (const key of Object.keys(chosen)) expect(window.localStorage.getItem(key)).toBeNull();
    expect(setAppearance).toHaveBeenLastCalledWith("system");
    undo();
    for (const [key, value] of Object.entries(chosen)) expect(window.localStorage.getItem(key)).toBe(value);
    expect(setAppearance).toHaveBeenLastCalledWith("dark");
  });

  it("has nothing to do when all is as it came", () => {
    expect(putAppearanceBack({ appearance: "system", setAppearance: vi.fn() })).toBeNull();
  });
});
