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
    fireEvent.click(screen.getByRole("button", { name: "Next file" }));
    expect(shownPicture()).toBe("a.png");
    fireEvent.keyDown(screen.getByRole("button", { name: "Close preview" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Close preview" })).toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it("goes on by a swipe, and a swipe doesn't close it", async () => {
    form();
    fireEvent.click((await screen.findAllByRole("button", { name: "Preview a.png" }))[0]);
    const viewer = screen.getByRole("dialog", { name: /png$/ });
    const pointer = (/** @type {string} */ kind, /** @type {number} */ x) => {
      const event = new Event(kind, { bubbles: true });
      Object.assign(event, { clientX: x, clientY: 0, isPrimary: true });
      fireEvent(viewer, event);
    };
    pointer("pointerdown", 300);
    pointer("pointerup", 100);
    fireEvent.click(viewer);
    expect(viewer.querySelector("img")?.getAttribute("alt")).toBe("b.png");
    expect(screen.getByText("2 of 2")).toBeTruthy();
  });

  it("a press shows a picture at full size, a double tap only once, and again fits it", async () => {
    form();
    fireEvent.click((await screen.findAllByRole("button", { name: "Preview a.png" }))[0]);
    const picture = () => /** @type {HTMLImageElement} */ (screen.getByRole("dialog", { name: /png$/ }).querySelector("img"));
    Object.defineProperty(picture(), "naturalWidth", { value: 4000 });
    fireEvent.load(picture());
    const press = (/** @type {number} */ at) => {
      const event = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(event, "timeStamp", { value: at });
      fireEvent(picture(), event);
    };
    press(1000);
    press(1100);
    expect(screen.getByTestId("picture-full")).toBeTruthy();
    expect(picture().getAttribute("aria-pressed")).toBe("true");
    press(2000);
    expect(screen.queryByTestId("picture-full")).toBeNull();
    expect(screen.getByRole("button", { name: "Close preview" })).toBeTruthy();
  });

  it("plays a sound file in the viewer", async () => {
    files.push({ id: "memo", filename: "memo.m4a", mime_type: "audio/mp4", is_image: false, size_bytes: 10 });
    form();
    fireEvent.click(await screen.findByRole("button", { name: "memo.m4a" }));
    expect(screen.getByRole("dialog", { name: "memo.m4a" }).querySelector("audio")?.getAttribute("src")).toBe("/memo");
    files.pop();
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
