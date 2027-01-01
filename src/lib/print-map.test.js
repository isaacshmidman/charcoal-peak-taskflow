// @ts-nocheck
import { afterEach, describe, expect, it } from "vitest";
import { afterMapPrint, fitMapToPage } from "./print-map";

const size = (el, width, height) => {
  Object.defineProperty(el, "offsetWidth", { value: width });
  Object.defineProperty(el, "offsetHeight", { value: height });
};
const zoom = () => document.documentElement.style.getPropertyValue("--map-zoom");

afterEach(() => { afterMapPrint(); document.body.innerHTML = ""; });

describe("printing with the map open", () => {
  it("zooms the sheet to the page, turned the way the sheet lies, and undoes it after", () => {
    document.body.innerHTML = '<div class="map-frame"><div class="map-scroll"><div class="map-world"></div></div></div>';
    size(document.querySelector(".map-frame"), 396, 830);
    size(document.querySelector(".map-world"), 396, 1450);
    fitMapToPage();
    expect(Number(zoom())).toBeCloseTo(990 / 1450);
    expect(document.head.textContent).toContain("portrait");
    afterMapPrint();
    expect(zoom()).toBe("");
    expect(document.head.textContent).not.toContain("@page");
  });

  it("does nothing on a page without the map", () => {
    fitMapToPage();
    expect(zoom()).toBe("");
  });
});
