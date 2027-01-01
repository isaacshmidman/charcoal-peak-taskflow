// @ts-nocheck
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useNoteForm } from "@/hooks/useNoteForm";
import { draftFor, readDraft, sendDrafts } from "@/lib/note-drafts";

const note = { id: "n1", title: "Old", content_json: "", content_text: "", schedule_json: "", updated_date: "2026-01-01T00:00:00Z" };

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => vi.useRealTimers());

describe("saving the open note", () => {
  it("sends waiting words the moment the page is closed, and keeps them until they are saved", async () => {
    let answer;
    const onSave = vi.fn(() => new Promise((resolve) => { answer = resolve; }));
    const { result } = renderHook(() => useNoteForm({ note, onSave }));
    act(() => result.current.setForm((f) => ({ ...f, title: "New words" })));
    expect(result.current.state).toBe("saving");

    act(() => { window.dispatchEvent(new Event("pagehide")); });
    expect(onSave).toHaveBeenCalledWith("n1", expect.objectContaining({ title: "New words" }));
    expect(readDraft("n1").data.title).toBe("New words");

    await act(async () => answer());
    expect(readDraft("n1")).toBeNull();
    expect(result.current.state).toBe("saved");
  });

  it("brings cut-off words back when the note is opened again, and saves them", async () => {
    const onSave = vi.fn(() => new Promise(() => {}));
    const first = renderHook(() => useNoteForm({ note, onSave }));
    act(() => first.result.current.setForm((f) => ({ ...f, title: "Cut off" })));
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    first.unmount();

    const again = vi.fn(async () => {});
    const { result } = renderHook(() => useNoteForm({ note, onSave: again }));
    expect(result.current.form.title).toBe("Cut off");
    await act(async () => {});
    expect(again).toHaveBeenCalledWith("n1", expect.objectContaining({ title: "Cut off" }));
  });

  it("leaves alone a note changed somewhere else since", async () => {
    localStorage.setItem("zephyrly_note_unsaved:n1", JSON.stringify({ data: { title: "Mine" }, base: { title: "Old" }, at: Date.parse("2026-02-01") }));
    const theirs = { ...note, title: "Theirs", updated_date: "2026-03-01T00:00:00Z" };
    expect(draftFor(theirs)).toBeNull();
    const send = vi.fn(async () => {});
    await sendDrafts([theirs], send);
    expect(send).not.toHaveBeenCalled();
    expect(readDraft("n1")).toBeNull();
  });

  it("saves nothing for a note being deleted", () => {
    const onSave = vi.fn(async () => {});
    const { result, unmount } = renderHook(() => useNoteForm({ note, onSave }));
    act(() => result.current.setForm((f) => ({ ...f, title: "Going" })));
    act(() => { result.current.take(); });
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    unmount();
    expect(onSave).not.toHaveBeenCalled();
    expect(readDraft("n1")).toBeNull();
  });

  it("says the words are kept on this device when there is no connection", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { result } = renderHook(() => useNoteForm({ note, onSave: async () => {} }));
    act(() => result.current.setForm((f) => ({ ...f, title: "Offline words" })));
    await act(async () => vi.advanceTimersByTime(500));
    expect(result.current.state).toBe("kept");
    online.mockRestore();
  });
});
