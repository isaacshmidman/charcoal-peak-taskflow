// @ts-nocheck
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AttachmentsField from "../AttachmentsField";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const files = ["a", "b"].map((id) => ({ id, filename: `${id}.png`, is_image: true, size_bytes: 10 }));
const remove = vi.fn(async () => {});
vi.mock("@/api/apiClient", () => ({
  apiClient: { attachments: { list: async () => files, urlFor: (/** @type {string} */ id) => `/${id}`, delete: (/** @type {string} */ id) => remove(id) } },
}));
const shown = vi.fn();
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (/** @type {any} */ t) => shown(t) }));
vi.mock("../DeleteToast.jsx", () => ({ showDeleteToast: (/** @type {any} */ t) => shown(t) }));

const closed = vi.fn();
const form = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <Dialog open onOpenChange={closed}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Edit task</DialogTitle>
        <AttachmentsField taskId="t1" pendingFiles={[]} setPendingFiles={() => {}} />
      </DialogContent>
    </Dialog>
  </QueryClientProvider>
);

describe("a task's files", () => {
  it("the viewer goes to the next and back, and Escape closes only it", async () => {
    form();
    fireEvent.click((await screen.findAllByRole("button", { name: "Preview a.png" }))[0]);
    const shownPicture = () => screen.getByRole("dialog", { name: /png$/ }).querySelector("img")?.getAttribute("alt");
    fireEvent.keyDown(screen.getByRole("button", { name: "Close preview" }), { key: "ArrowRight" });
    expect(shownPicture()).toBe("b.png");
    fireEvent.click(screen.getByRole("button", { name: "Next picture" }));
    expect(shownPicture()).toBe("a.png");
    fireEvent.keyDown(screen.getByRole("button", { name: "Close preview" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Close preview" })).toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it("a removed file can be brought back, and is only deleted when the message goes", async () => {
    form();
    fireEvent.click(await screen.findByRole("button", { name: "Remove a.png" }));
    expect(screen.queryByRole("button", { name: "Remove a.png" })).toBeNull();
    expect(remove).not.toHaveBeenCalled();
    const { onUndo } = shown.mock.calls.at(-1)[0];
    const { act } = await import("@testing-library/react");
    act(() => onUndo());
    expect(screen.getByRole("button", { name: "Remove a.png" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove b.png" }));
    await act(async () => shown.mock.calls.at(-1)[0].onGone());
    expect(remove).toHaveBeenCalledWith("b");
  });
});
