import { afterEach, describe, expect, it } from "vitest";
import { writePref } from "./device-prefs";

afterEach(() => window.localStorage.clear());

describe("device prefs on the page", () => {
  it("marks text size and rows on <html>, and unmarks the usual ones", () => {
    writePref("textSize", "larger");
    writePref("rows", "close");
    expect(document.documentElement.dataset.textSize).toBe("larger");
    expect(document.documentElement.dataset.rows).toBe("close");
    writePref("textSize", "normal");
    writePref("rows", "roomy");
    expect(document.documentElement.hasAttribute("data-text-size")).toBe(false);
    expect(document.documentElement.hasAttribute("data-rows")).toBe(false);
  });
});
