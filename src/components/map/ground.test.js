import { describe, expect, it } from "vitest";
import { mapFor } from "@/lib/climb/map";
import { worldFor } from "@/lib/world/world";
import { groundOf, workOut } from "./ground";

const land = worldFor({
  pages: [{ id: "home", name: "Home", sub: "", to: "/Home" }, { id: "notes", name: "Notes", sub: "", to: "/Notes" }],
  tags: [{ name: "a", open: 1, done: 0, late: 0 }, { name: "b", open: 1, done: 300, late: 0 }],
  arrangement: { tags: null, spots: {} }, tagPath: (t) => t, wayPath: (t) => t,
});
const sheet = mapFor({ width: 400, height: 300, land });
const [small, big] = sheet.places.filter((p) => p.kind === "tag");

describe("the ground of the map", () => {
  it("is highest at the mountains, the more so the more is done there", () => {
    const { high } = groundOf(sheet);
    expect(high(big.x, big.y)).toBeGreaterThan(high(small.x, small.y));
    expect(high(small.x, small.y)).toBeGreaterThan(high(small.x + small.r * 1.6, small.y));
  });

  it("has water where the lake is and nowhere else", () => {
    const { lake } = groundOf(sheet);
    const [l] = sheet.lakes;
    expect(lake(l.x, l.y)).toBeGreaterThan(1);
    expect(lake(big.x, big.y)).toBeLessThan(0.9);
  });

  it("fills every pixel inside the margin, and keeps trees off the title and the water", () => {
    const { out, w, h, x0, trees } = workOut({ sheet, dark: false, scale: 1, edge: 12, clear: { x: 200, y: 100 } });
    expect([w, h, x0]).toEqual([sheet.W - 24, sheet.H - 24, 12]);
    expect(out).toHaveLength(w * h * 4);
    for (let i = 3; i < out.length; i += 4001 * 4) expect(out[i]).toBe(255);
    const { lake } = groundOf(sheet);
    expect(trees.every((t) => !(t.x < 200 && t.y < 100) && lake(t.x, t.y) < 1)).toBe(true);
  });
});
