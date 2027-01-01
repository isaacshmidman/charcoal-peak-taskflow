// @ts-nocheck
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import GoneLink from "@/components/GoneLink";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { sayGone } from "@/lib/gone-link";

const restoreTask = vi.fn(async () => ({ id: "new" }));
const restoreNote = vi.fn(async () => ({ id: "n2" }));
vi.mock("@/hooks/useRestoreDeleted", () => ({ useRestoreDeleted: () => ({ restoreTask, restoreNote }) }));
vi.mock("@/hooks/useOfflineEntityMutation", () => ({ useOfflineEntityMutation: () => ({ update: async () => {} }) }));
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: vi.fn() }));
const record = { id: "d1", task_id: "t1", title: "Buy milk" };
const deletedNote = { id: "dn1", note_id: "n1", title: "Trip" };
vi.mock("@/api/apiClient", () => ({
  apiClient: { entities: {
    DeletedTask: { list: async () => [record] },
    DeletedNote: { list: async () => [deletedNote] },
    Note: { list: async () => [{ id: "kept" }] },
  } },
}));

const show = (at = "/Today") => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[at]}><GoneLink /></MemoryRouter></QueryClientProvider>,
);
const said = () => vi.mocked(showDeleteToast).mock.calls.at(-1)?.[0];

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("a link to something deleted", () => {
  it("says it is in Recently deleted, and restores it", async () => {
    show();
    act(() => sayGone("task", "t1"));
    await waitFor(() => expect(said()?.label).toBe("It's in Recently deleted"));
    expect(said().also.label).toBe("See it");
    await act(async () => { await said().action.run(); });
    expect(restoreTask).toHaveBeenCalledWith(record);
    expect(said().label).toBe("“Buy milk” is back");
  });

  it("says only that it is gone when it isn't there either", async () => {
    show();
    act(() => sayGone("task", "nope"));
    await waitFor(() => expect(said()?.label).toBe("That task isn’t here any more"));
  });

  it("notices a deleted note named in the address", async () => {
    show("/Notes?note=n1");
    await waitFor(() => expect(said()?.label).toBe("It's in Recently deleted"));
    await act(async () => { await said().action.run(); });
    expect(restoreNote).toHaveBeenCalledWith(deletedNote);
  });

  it("says nothing about a note that is there", async () => {
    show("/Notes?note=kept");
    await act(async () => { await new Promise((done) => setTimeout(done, 30)); });
    expect(showDeleteToast).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
