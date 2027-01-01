// @ts-nocheck
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import TaskForm from "./index";

const priorities = [{ id: "p1", name: "Normal", order: 1 }];
vi.mock("@/api/apiClient", () => ({
  apiClient: {
    entities: {
      Priority: { list: async () => priorities },
      SavedTag: { list: async () => [], create: async () => ({}) },
    },
    notifications: { getSettings: async () => ({ settings: { enabled: true } }) },
    attachments: { list: async () => [], urlFor: () => "" },
  },
}));
const toasts = vi.fn();
vi.mock("@/components/tasks/DeleteToast", () => ({ showDeleteToast: (/** @type {any} */ t) => toasts(t) }));
vi.mock("@/components/tasks/DeleteToast.jsx", () => ({ showDeleteToast: (/** @type {any} */ t) => toasts(t) }));
const update = vi.fn();
const createTask = vi.fn(async () => ({ id: "made" }));
vi.mock("@/hooks/useOfflineMutation", () => ({
  useOfflineMutation: () => ({ createTask: (/** @type {any} */ d) => createTask(d), updateTask: update, deleteTask: vi.fn(), completeRecurringTask: vi.fn() }),
}));
const asked = vi.fn();
vi.mock("@/lib/task-window", () => ({ openTask: vi.fn(), openNewTask: (/** @type {any} */ d) => asked(d) }));

const stored = { id: "t1", title: "Buy milk", status: "todo", due_date: "", task_time: "", priority_id: "p1", tags: [] };

/** A page that closes and reopens the form, as the real ones do. */
function Page({ task = null, onSubmit, draft = null, parts = [] }) {
  const [open, setOpen] = useState(true);
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        {!open && <button type="button" onClick={() => setOpen(true)}>again</button>}
        <TaskForm open={open} onOpenChange={setOpen} task={open ? task : null} onSubmit={onSubmit} initialDraft={draft} existingSubtasks={parts} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const title = () => /** @type {HTMLTextAreaElement} */ (screen.getByTestId("task-form-title"));
/** What the line under the title says it has read. */
const understood = () => within(screen.getByTestId("title-understood")).getAllByRole("button")
  .map((b) => b.querySelector("span[dir]")?.textContent);
/** "yyyy-MM-dd", `n` days from today. */
const day = (/** @type {number} */ n) => {
  const d = new Date(Date.now());
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const type = (/** @type {string} */ text) => fireEvent.change(title(), { target: { value: text, selectionStart: text.length } });
const press = (/** @type {string} */ testid) => fireEvent.click(screen.getByTestId(testid));
const wait = (ms = 500) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

beforeEach(() => { toasts.mockClear(); update.mockClear(); asked.mockClear(); createTask.mockClear(); });
afterEach(() => vi.useRealTimers());

describe("editing a task", () => {
  it("offers only Close until something is changed", () => {
    render(<Page task={stored} onSubmit={vi.fn()} />);
    expect(screen.getByTestId("task-form-close").textContent).toBe("Close");
    expect(screen.queryByTestId("task-form-submit")).toBeNull();
    expect(screen.queryByTestId("task-form-cancel")).toBeNull();
    type("Buy oat milk");
    expect(screen.getByTestId("task-form-submit").textContent).toBe("Save changes");
    // Changed back, the buttons stay where they are.
    type("Buy milk");
    expect(screen.getByTestId("task-form-cancel")).toBeTruthy();
  });

  it("never dates a task by its words unasked", async () => {
    const onSubmit = vi.fn(async () => ({ id: "t1" }));
    render(<Page task={stored} onSubmit={onSubmit} />);
    type("Buy milk tomorrow 5pm");
    await wait();
    expect(screen.queryByTestId("title-understood")).toBeNull();
    expect(screen.getByTestId("title-offer")).toBeTruthy();
    expect(onSubmit.mock.calls.map((c) => c[0])).toEqual([{ title: "Buy milk tomorrow 5pm" }]);
  });

  it("saves a task that has no date, and says so", async () => {
    const onSubmit = vi.fn(async () => ({ id: "t1" }));
    render(<Page task={stored} onSubmit={onSubmit} />);
    expect(screen.queryByText("Saved")).toBeNull();
    type("Buy oat milk");
    await wait();
    // Only what changed is written.
    expect(onSubmit).toHaveBeenCalledWith({ title: "Buy oat milk" }, [], "t1");
    expect(screen.getByRole("status").textContent).toBe("Saved");
  });

  it("Cancel puts back every field, and offers the changes back", async () => {
    const onSubmit = vi.fn(async () => ({ id: "t1" }));
    render(<Page task={stored} onSubmit={onSubmit} />);
    type("Buy oat milk");
    await wait();
    type("Buy goat milk"); // not yet saved when Cancel is pressed
    press("task-form-cancel");
    await wait();
    expect(onSubmit.mock.calls.map((c) => c[0])).toEqual([{ title: "Buy oat milk" }, { title: "Buy milk" }]);
    act(() => toasts.mock.calls[0][0].onUndo());
    expect(update).toHaveBeenCalledWith("t1", { title: "Buy goat milk" });
  });

  it("Cancel before anything was saved writes nothing", async () => {
    const onSubmit = vi.fn(async () => ({ id: "t1" }));
    render(<Page task={stored} onSubmit={onSubmit} />);
    type("Buy oat milk");
    press("task-form-cancel");
    await wait();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("a new task", () => {
  it("Create pressed too soon says what is missing and moves there", () => {
    render(<Page onSubmit={vi.fn()} />);
    press("task-form-submit");
    expect(screen.getByRole("alert").textContent).toBe("Give it a name first.");
    expect(document.activeElement).toBe(title());
  });

  it("closed with words in it, it can be brought back", async () => {
    render(<Page onSubmit={vi.fn()} />);
    type("Call mum");
    press("task-form-cancel");
    const toast = toasts.mock.calls[0][0];
    expect(toast.label).toBe("Task not saved");
    toast.action.run();
    const seed = asked.mock.calls[0][0];
    render(<Page onSubmit={vi.fn()} draft={seed} />);
    await waitFor(() => expect(title().value).toBe("Call mum"));
  });

  it("reads the day and time as they are typed, and takes the words out only when made", async () => {
    const onSubmit = vi.fn(async () => ({ id: "n1" }));
    render(<Page onSubmit={onSubmit} />);
    type("call mum tomorrow 5pm");
    expect(understood()).toEqual([expect.any(String), "5:00 PM"]);
    const hills = screen.getByTestId("when-band");
    expect(within(hills).getByRole("button", { name: /^Tomorrow/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByText("from the title")).toHaveLength(2);
    expect(title().value).toBe("call mum tomorrow 5pm");
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ title: "call mum", due_date: day(1), task_time: "5:00PM", task_end_time: "6:00PM" });
  });

  it("leaves a day chosen by hand, and the words that named another one", async () => {
    const onSubmit = vi.fn(async () => ({ id: "n1" }));
    render(<Page onSubmit={onSubmit} />);
    type("call mum tomorrow 5pm");
    fireEvent.click(within(screen.getByTestId("when-band")).getByRole("button", { name: /^Today/ }));
    expect(understood()).toEqual(["5:00 PM"]);
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ title: "call mum tomorrow", due_date: day(0), task_time: "5:00PM" });
  });

  it("turns a pressed piece back into plain words, and doesn't read it again", async () => {
    const onSubmit = vi.fn(async () => ({ id: "n1" }));
    render(<Page onSubmit={onSubmit} />);
    type("call mum tomorrow");
    fireEvent.click(within(screen.getByTestId("title-understood")).getByRole("button"));
    expect(screen.queryByTestId("title-understood")).toBeNull();
    type("call mum about tomorrow");
    expect(screen.queryByTestId("title-understood")).toBeNull();
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ title: "call mum about tomorrow", due_date: day(0) });
  });

  it("puts a pressed tag back where it was, and a space after it doesn't take it again", async () => {
    const onSubmit = vi.fn(async () => ({ id: "n1" }));
    render(<Page onSubmit={onSubmit} />);
    type("Sweep #yard");
    type("Sweep #yard ");
    expect(title().value).toBe("Sweep ");
    expect(understood()).toEqual(["#yard"]);
    fireEvent.click(within(screen.getByTestId("title-understood")).getByRole("button"));
    expect(title().value).toBe("Sweep #yard");
    type("Sweep #yard ");
    expect(title().value).toBe("Sweep #yard ");
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ title: "Sweep #yard ", tags: [] });
  });

  it("keeps what it read while a tag is being typed", () => {
    render(<Page onSubmit={vi.fn()} />);
    type("call mum tomorrow 5pm #");
    expect(understood()).toEqual([expect.any(String), "5:00 PM"]);
  });

  it("only offers the words' day when the form was opened on a day", async () => {
    const onSubmit = vi.fn(async () => ({ id: "n1" }));
    render(<Page onSubmit={onSubmit} draft={{ due_date: "2027-03-02" }} />);
    type("call mum tomorrow");
    expect(screen.queryByTestId("title-understood")).toBeNull();
    expect(screen.getByTestId("title-offer")).toBeTruthy();
    press("title-offer");
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ title: "call mum", due_date: day(1) });
  });

  it("Shift Enter creates it and leaves a fresh form with the same day and tags", async () => {
    const onSubmit = vi.fn(async () => ({ id: "n1" }));
    render(<Page onSubmit={onSubmit} draft={{ due_date: "2027-03-02", tags: ["home"] }} />);
    type("Water plants");
    fireEvent.keyDown(title(), { key: "Enter", shiftKey: true });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(title().value).toBe("");
    type("Feed cat");
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0]).toMatchObject({ title: "Feed cat", due_date: "2027-03-02", tags: ["home"] });
  });

  it("offers one task for each pasted line", async () => {
    let n = 0;
    const onSubmit = vi.fn(async () => ({ id: `n${(n += 1)}` }));
    render(<Page onSubmit={onSubmit} />);
    fireEvent.paste(title(), { clipboardData: { getData: () => "- one\n- two\n\n- three", files: [] } });
    type("- one - two - three");
    fireEvent.click(screen.getByRole("button", { name: "Make 3 tasks" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(3));
    expect(onSubmit.mock.calls.map((c) => c[0].title)).toEqual(["one", "two", "three"]);
  });

  it("adds a pasted picture to Files", () => {
    render(<Page onSubmit={vi.fn()} />);
    const file = new File(["x"], "shot.png", { type: "image/png" });
    fireEvent.paste(title(), { clipboardData: { getData: () => "", files: [file] } });
    expect(screen.getByText("shot.png")).toBeTruthy();
  });
});

describe("a finished task", () => {
  const done = { ...stored, status: "done", completed_at: "2026-03-05T12:00:00.000Z", due_date: "2026-03-05", created_date: "2026-03-01T12:00:00.000Z" };

  it("shows its box ticked, when it was finished and when it was added", () => {
    render(<Page task={done} onSubmit={vi.fn()} />);
    expect(screen.getByRole("checkbox", { name: "Mark not done" }).getAttribute("aria-checked")).toBe("true");
    // Both in one line.
    expect(screen.getByRole("button", { name: /^finished Mar 5/ }).parentElement?.textContent).toMatch(/^Added Mar 1.*, finished Mar 5/);
    expect(screen.getAllByText(/Added Mar 1/)).toHaveLength(1);
  });

  it("its copy starts open and dated today, with its parts", async () => {
    render(<Page task={done} onSubmit={vi.fn()} parts={[{ id: "s", title: "Get bags", status: "done" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy task" }));
    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(2));
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const [[copy], [part]] = /** @type {any} */ (createTask.mock.calls);
    expect(copy).toMatchObject({ title: "Buy milk", status: "todo", completed_at: "", due_date: today });
    expect(copy.id).toBeUndefined();
    expect(part).toMatchObject({ title: "Get bags", status: "todo", parent_id: "made" });
  });
});

describe("the parts of a new task", () => {
  const box = () => screen.getByLabelText("New subtask");

  it("keeps words still in the subtask box, on Create and with the draft", async () => {
    const onSubmit = vi.fn(async () => ({ id: "made" }));
    render(<Page onSubmit={onSubmit} />);
    type("Pack");
    fireEvent.change(box(), { target: { value: "Find the tape" } });
    // Closed without Create: brought back with the words still in the box.
    press("task-form-cancel");
    act(() => toasts.mock.calls[0][0].action.run());
    expect(asked.mock.calls[0][0].draftKey).toBeTruthy();

    fireEvent.click(screen.getByText("again"));
    type("Pack");
    fireEvent.change(box(), { target: { value: "Find the tape" } });
    fireEvent.keyDown(box(), { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: "Pack" }), ["Find the tape"], null));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("subtask_text");
  });
});

describe("words read from a new task's title", () => {
  it("reads every weekday, and sets the repeat", async () => {
    const onSubmit = vi.fn(async () => ({ id: "made" }));
    render(<Page onSubmit={onSubmit} />);
    type("Stand up every weekday at 9am");
    expect(understood()).toEqual(["9:00 AM", "Every weekday"]);
    press("task-form-submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [data] = /** @type {any} */ (onSubmit.mock.calls[0]);
    expect(data).toMatchObject({ title: "Stand up", task_type: "recurring", recurrence: "weekdays", task_time: "9:00AM" });
    // Never on a weekend.
    expect([1, 2, 3, 4, 5]).toContain(new Date(`${data.due_date}T00:00:00`).getDay());
  });
});

describe("a new task on a phone", () => {
  const phone = () => vi.stubGlobal("matchMedia", (/** @type {string} */ query) => ({
    matches: query.includes("max-width: 767px"), addEventListener: () => {}, removeEventListener: () => {},
  }));
  afterEach(() => { vi.unstubAllGlobals(); window.localStorage.clear(); });
  const rest = () => screen.getByTestId("task-form-date-trigger").closest(".hidden");

  it("keeps the rest under More, and stays open if left open", () => {
    phone();
    const first = render(<Page onSubmit={vi.fn()} />);
    expect(rest()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^More/ }));
    expect(rest()).toBeNull();
    first.unmount();
    render(<Page onSubmit={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Less" })).toBeTruthy();
  });

  it("opens by itself for a task that starts with something under it", () => {
    phone();
    render(<Page onSubmit={vi.fn()} draft={{ task_time: "9:00AM", task_end_time: "10:00AM" }} />);
    expect(rest()).toBeNull();
  });

  it("shows an existing task whole", () => {
    phone();
    render(<Page task={stored} onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /^More/ })).toBeNull();
    expect(rest()).toBeNull();
  });

  it("closes when pulled down by its head, and the words can be brought back", () => {
    phone();
    const width = window.innerWidth;
    window.innerWidth = 390;
    render(<Page onSubmit={vi.fn()} />);
    type("Pack");
    const head = screen.getByTestId("form-head");
    const pull = (/** @type {string} */ kind, /** @type {number} */ y) => {
      const event = new Event(kind, { bubbles: true });
      Object.assign(event, { pointerId: 1, pointerType: "touch", clientY: y, button: 0 });
      fireEvent(head, event);
    };
    pull("pointerdown", 80);
    pull("pointermove", 260);
    pull("pointerup", 260);
    window.innerWidth = width;
    expect(screen.queryByTestId("task-form-dialog")).toBeNull();
    expect(toasts.mock.calls[0][0].action.label).toBe("Bring it back");
  });
});
