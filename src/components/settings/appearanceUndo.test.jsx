// @ts-nocheck
import { afterEach, describe, expect, it } from "vitest";
import { changeAppearance } from "./appearanceReset";
import { readPref, writePref } from "@/lib/device-prefs";
import { look, setLook, USUAL } from "@/lib/climb/look";
import { forgetUndos, keepForRedo, takeRedo, takeUndo } from "@/lib/undo-history";

afterEach(() => { forgetUndos(); setLook(USUAL); window.localStorage.clear(); });

const undo = () => { const way = takeUndo(); way.run(); keepForRedo(way); return way; };

describe("z after a change on Appearance", () => {
  it("takes back only the last one, and can make it again", () => {
    changeAppearance("Text size", () => writePref("textSize", "large"));
    changeAppearance("Rows", () => writePref("rows", "close"));
    expect(undo().undone).toBe("Rows put back");
    expect([readPref("textSize"), readPref("rows")]).toEqual(["large", "roomy"]);
    takeRedo().redo();
    expect(readPref("rows")).toBe("close");
  });

  it("covers the climber's clothes", () => {
    const before = look().jacket;
    changeAppearance("Jacket", () => setLook({ jacket: "lake" }));
    undo();
    expect(look().jacket).toBe(before);
  });

  it("remembers nothing when nothing changed", () => {
    changeAppearance("Rows", () => writePref("rows", "roomy"));
    expect(takeUndo()).toBeNull();
  });
});
