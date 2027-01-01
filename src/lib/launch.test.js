// @ts-nocheck
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/navigation", () => ({ startPath: () => "/Today" }));

const { launchAddress, sharedTask } = await import("./launch");

const shared = (values) => sharedTask(new URLSearchParams(values));

describe("coming in from outside", () => {
  it("keeps what was asked for on the way to the opening page", () => {
    expect(launchAddress({ pathname: "/", search: "?do=search" })).toBe("/Today?do=search");
    expect(launchAddress({ pathname: "/", search: "" })).toBe("/Today");
    expect(launchAddress({ pathname: "/share", search: "?title=Hi" })).toBe("/Today?title=Hi&do=new");
  });

  it("starts a task from a shared page, however the browser sends it", () => {
    expect(shared({ title: "A page", url: "https://a.example" })).toEqual({ title: "A page", description: "https://a.example" });
    expect(shared({ text: "https://a.example" })).toEqual({ title: "https://a.example" });
    expect(shared({ title: "A page", text: "Look https://a.example", url: "https://a.example" })).toEqual({ title: "A page", description: "Look https://a.example" });
    expect(shared({})).toBeNull();
  });
});
