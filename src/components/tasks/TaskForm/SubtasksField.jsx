// @ts-nocheck
/**
 * @file The Subtasks row: a short checklist, then a box to add to it.
 *
 * Saved subtasks can be ticked, opened (click the title) and deleted.
 * Ones typed into a form that hasn't been saved yet are listed the same
 * way, minus the tick — they are created with the task. Only rendered
 * when this form is NOT itself a subtask form (`parentId` is falsy).
 */
import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { afterPress } from "@/lib/afterPress";
import { pastedLines } from "@/components/tasks/TaskCard/pasteLines";
import { cn } from "@/lib/utils";

const rowClass = "group/sub flex min-h-8 items-start gap-2.5 py-1";
const removeClass =
  "mt-0.5 shrink-0 rounded p-0.5 text-ink-300 transition-colors hover:text-red-600 focus-visible:text-red-600 dark:text-ink-600 dark:hover:text-red-400";

export default function SubtasksField({
  form,
  setForm,
  task,
  existingSubtasks,
  onToggleSubtask,
  onDeleteSubtask,
  onEditSubtask,
  // Keeps the words in the box with the form, as `subtask_text`, so a draft
  // and Create both have them before they are added to the list.
  inForm = false,
}) {
  const [own, setOwn] = useState("");
  const text = inForm ? form.subtask_text || "" : own;
  const setText = (next) => (inForm ? setForm((f) => ({ ...f, subtask_text: next })) : setOwn(next));
  // What the last paste put on the list, until it is taken back.
  const [pasted, setPasted] = useState(/** @type {string[]} */ ([]));
  const saved = task ? existingSubtasks : [];
  const pending = form.subtask_titles || [];

  // Read from the form it writes to: a late call (after the press that
  // started a fresh form) must not bring the last one's words with it.
  const add = () => {
    setForm((f) => {
      const title = (inForm ? f.subtask_text || "" : own).trim();
      if (!title) return f;
      return { ...f, subtask_titles: [...(f.subtask_titles || []), title], ...(inForm ? { subtask_text: "" } : {}) };
    });
    if (!inForm) setOwn("");
  };
  /** A pasted list is a part a line, with one Undo for them all. */
  const onPaste = (e) => {
    const lines = pastedLines(e.clipboardData.getData("text/plain"));
    if (lines.length < 2) return;
    e.preventDefault();
    const { selectionStart: from, selectionEnd: to } = e.currentTarget;
    lines[0] = `${text.slice(0, from ?? text.length)}${lines[0]}`.trim();
    lines[lines.length - 1] = `${lines[lines.length - 1]}${text.slice(to ?? text.length)}`.trim();
    setForm((f) => ({ ...f, subtask_titles: [...(f.subtask_titles || []), ...lines] }));
    setText("");
    setPasted(lines);
  };
  const undoPaste = () => {
    setForm((f) => {
      const titles = [...(f.subtask_titles || [])];
      for (const line of pasted) {
        const at = titles.lastIndexOf(line);
        if (at >= 0) titles.splice(at, 1);
      }
      return { ...f, subtask_titles: titles };
    });
    setPasted([]);
  };
  const removePending = (index) =>
    setForm((f) => ({ ...f, subtask_titles: (f.subtask_titles || []).filter((_, i) => i !== index) }));

  return (
    <div>
      {(saved.length > 0 || pending.length > 0) && (
        <ul className="mb-1.5" data-testid="task-form-subtasks">
          {saved.map((sub) => {
            const done = sub.status === "done";
            return (
              <li key={sub.id} className={rowClass}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={done ? `Mark ${sub.title} not done` : `Mark ${sub.title} done`}
                  onClick={() => onToggleSubtask?.(sub)}
                  className={cn(
                    "mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
                    done
                      ? "border-sun-400 bg-sun-400 text-ink-900"
                      : "border-ink-400 hover:border-ink-600 dark:border-ink-500 dark:hover:border-ink-300"
                  )}
                >
                  {done && <Check className="h-3 w-3" strokeWidth={3} />}
                </button>
                <button
                  type="button"
                  onClick={() => onEditSubtask?.(sub)}
                  title="Open subtask"
                  className={cn(
                    "min-w-0 flex-1 [overflow-wrap:anywhere] text-left text-sm leading-6 text-foreground hover:underline",
                    done && "text-ink-400 line-through dark:text-ink-500"
                  )}
                >
                  {sub.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete subtask ${sub.title}`}
                  onClick={() => onDeleteSubtask?.(sub)}
                  className={removeClass}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            );
          })}
          {pending.map((title, index) => (
            <li key={`${index}:${title}`} className={rowClass}>
              <span aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 rounded-[5px] border border-dashed border-ink-300 dark:border-ink-600" />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-sm leading-6 text-foreground">{title}</span>
              <button
                type="button"
                aria-label={`Remove subtask ${title}`}
                onClick={() => removePending(index)}
                className={removeClass}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <Input
          placeholder="Add a subtask"
          aria-label="New subtask"
          dir="auto"
          value={text}
          enterKeyHint="done"
          onPaste={onPaste}
          onChange={(e) => setText(e.target.value)}
          // Leaving the box with something typed keeps it — otherwise
          // pressing Create straight after typing would drop it. It joins
          // the list once the mouse is up: adding a row mid-press would
          // move whatever is being clicked out from under the pointer.
          onBlur={() => afterPress(add)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent?.isComposing) return;
            // Mod+Enter finishes the form, which has these words already.
            if (inForm && (e.metaKey || e.ctrlKey)) return;
            // Enter here adds a subtask; it must never finish the form.
            e.preventDefault();
            e.stopPropagation();
            add();
          }}
        />
        <Button
          type="button"
          variant="outline"
          aria-label="Add subtask"
          disabled={!text.trim()}
          onClick={add}
          className="h-9 w-9 shrink-0 px-0"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {pasted.length > 0 && pasted.every((line) => pending.includes(line)) && (
        <p role="status" className="mt-1.5 text-xs text-ink-500 dark:text-ink-400">
          Added {pasted.length} subtasks.{" "}
          <button type="button" onClick={undoPaste} className="rounded font-semibold text-ink-900 underline-offset-2 hover:underline dark:text-ink-100">
            Undo
          </button>
        </p>
      )}
    </div>
  );
}
