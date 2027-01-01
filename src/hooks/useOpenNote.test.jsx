import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { useOpenNote } from "@/hooks/useOpenNote";

const notes = [{ id: "a" }, { id: "b" }];
const at = (path, roomy) => renderHook(
  () => ({ ...useOpenNote({ notes, fallback: notes[0], ready: true, roomy }), location: useLocation(), navigate: useNavigate() }),
  { wrapper: ({ children }) => <MemoryRouter initialEntries={["/Today", path]} initialIndex={1}>{children}</MemoryRouter> },
);

describe("the open note in the address", () => {
  it("opens the one the address names", () => {
    expect(at("/Notes?note=b", true).result.current.openNote.id).toBe("b");
  });

  it("names the note beside the list, and switching replaces", () => {
    const { result } = at("/Notes", true);
    expect(result.current.location.search).toBe("?note=a");
    act(() => result.current.open("b"));
    expect(result.current.location.search).toBe("?note=b");
    act(() => result.current.navigate(-1));
    expect(result.current.location.pathname).toBe("/Today");
  });

  it("makes opening a step on a phone, so Back returns to the list", () => {
    const { result } = at("/Notes", false);
    expect(result.current.openNote).toBeNull();
    act(() => result.current.open("b"));
    expect(result.current.openNote.id).toBe("b");
    act(() => result.current.close());
    expect(result.current.openNote).toBeNull();
    expect(result.current.location.search).toBe("");
    act(() => result.current.navigate(-1));
    expect(result.current.location.pathname).toBe("/Today");
  });

  it("drops an id that names nothing", () => {
    const { result } = at("/Notes?note=gone", false);
    expect(result.current.location.search).toBe("");
  });
});
