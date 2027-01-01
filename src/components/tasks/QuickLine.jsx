/**
 * @file The line at the foot of a task list: press "Add a task" and type.
 * `#tag` and `!priority` are understood as in the form, and so is a day or a
 * time at the end ("call mum friday 5pm"), which is shown before it is used
 * and can be kept as words. Enter adds and stays for the next one; Escape, or
 * leaving it empty, closes it. Each can be taken back.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addDays } from "date-fns/addDays";
import { useLocation } from "react-router-dom";
import { Plus } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import TitleTokenInput from "@/components/tasks/QuickAdd/TitleTokenInput";
import { completedTokenAt } from "@/components/tasks/QuickAdd/titleTokens";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { truncateToastTitle } from "@/hooks/useDeleteWithUndo";
import { useKeepTags } from "@/hooks/useKeepTags";
import { parseWhen } from "@/lib/title-when";
import { sameTag } from "@/lib/task-form-words";
import { endFor } from "@/lib/task-length";
import { sayTime } from "@/lib/clock";
import { sayDay } from "@/lib/quick-days";
import { fromDateStr, toDateStr } from "@/lib/dates";

const GRAMMAR = { tags: true, priority: true };
const EMPTY = { title: "", tags: [], priority_id: "" };

/**
 * @param {{
 *   actions: any,                 // useTaskActions()
 *   priorities?: any[],
 *   tags?: string[],              // worn by everything added here (a tag's page)
 *   onAdded?: (id: string) => void,  // to light it where it lands
 *   day?: string,                 // the day of what names none (a hill's)
 *   onClose?: () => void,         // given, the line is open from the start and its opener is elsewhere
 *   onMore?: (seed: object) => void,  // "More": the whole form, with what is typed
 * }} props
 */
export default function QuickLine({ actions, priorities = [], tags = [], onAdded, day, onClose, onMore }) {
  const [open, setOpen] = useState(!!onClose);
  const [form, setForm] = useState(EMPTY);
  // The title whose last words the person asked to keep as words.
  const [asWords, setAsWords] = useState("");
  const keepTags = useKeepTags();
  const { pathname } = useLocation();
  const { data: savedTags = [] } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
    enabled: open,
  });

  const heard = asWords && form.title.startsWith(asWords) ? null : parseWhen(form.title, new Date());
  const close = () => { setForm(EMPTY); setAsWords(""); if (onClose) onClose(); else setOpen(false); };
  const more = () => {
    onMore?.({
      title: heard ? heard.title : form.title.trim(),
      due_date: heard?.date || day,
      ...(heard?.time && { task_time: heard.time, task_end_time: endFor(heard.time) }),
      ...((tags.length || form.tags.length) && { tags: [...new Set([...tags, ...form.tags])] }),
      ...(form.priority_id && { priority_id: form.priority_id }),
    });
    close();
  };

  const add = () => {
    let title = form.title.trim();
    if (!title) return;
    // A token with no space after it counts too.
    const last = completedTokenAt(title, title.length, GRAMMAR, priorities);
    const typed = last?.fields || {};
    if (last) title = title.slice(0, last.start).trim();
    const when = asWords && title.startsWith(asWords) ? null : parseWhen(title, new Date());
    if (when) title = when.title;
    // Only tags and the like so far: they wait for a name.
    if (!title) return;

    const known = savedTags.map((tag) => tag.name);
    const worn = [...new Set([...tags, ...form.tags, ...(typed.tags || []).map((name) => sameTag(name, [...form.tags, ...known]))])];
    const time = when?.time || "";
    let due = when?.date || day || toDateStr(new Date());
    // Every weekday doesn't start on a weekend.
    if (when?.repeat) while ([0, 6].includes(fromDateStr(due).getDay())) due = toDateStr(addDays(fromDateStr(due), 1));
    // The one in the middle is the usual priority, as in the form.
    const usual = (priorities[Math.floor(priorities.length / 2)] || priorities[0])?.id || "";
    setForm(EMPTY);
    setAsWords("");

    const making = actions.createTask({
      title, description: "", priority_id: typed.priority_id || form.priority_id || usual, status: "todo", task_type: when?.repeat ? "recurring" : "one_time",
      recurrence: when?.repeat || "none", due_date: due, task_time: time, task_end_time: time ? endFor(time) : "", tags: worn, reminder: "",
    });
    keepTags(worn);
    // Where it went, when it isn't on this page.
    const elsewhere = (pathname === "/Today" && due > toDateStr(new Date())) || (day && due !== day) ? ` to ${sayDay(due)}` : "";
    making.then((made) => {
      if (!made?.id) return;
      onAdded?.(made.id);
      showDeleteToast({
        label: `Added “${truncateToastTitle(title)}”${elsewhere}`,
        undone: `“${truncateToastTitle(title)}” taken away again`,
        onUndo: () => actions.deleteTask(made.id, { skipDeletedRecord: true }),
      });
    }).catch(() => { /* said by the save itself, with a way to try again */ });
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="quick-line-open"
        className="flex min-h-11 w-full max-w-5xl items-center gap-3 rounded-lg px-1 text-left text-[15px] text-ink-500 hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100 [.land_&]:px-0"
      >
        <Plus aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
        Add a task
      </button>
    );
  }

  const priority = priorities.find((p) => p.id === form.priority_id);
  const chips = [...form.tags.map((tag) => `#${tag}`), priority ? `!${priority.name}` : ""].filter(Boolean);
  return (
    <div
      data-testid="quick-line"
      className="max-w-5xl"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.preventDefault();
        close();
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        if (!form.title.trim() && !chips.length) close();
      }}
    >
      <div className="flex items-start gap-3 rounded-xl border border-border-strong bg-surface-card px-3 py-2 focus-within:border-ink-900 dark:focus-within:border-sun-400">
        <Plus aria-hidden="true" className="mt-1 h-[18px] w-[18px] shrink-0 text-ink-500 dark:text-ink-400" />
        <div className="min-w-0 flex-1">
          <TitleTokenInput
            form={form}
            setForm={setForm}
            grammar={GRAMMAR}
            priorities={priorities}
            savedTags={savedTags}
            label="Add a task"
            placeholder="Add a task"
            testid="quick-line-input"
            autoFocus
            onEnter={add}
            inputClassName="text-[16px] leading-6"
          />
        </div>
      </div>
      <p className="flex min-h-7 flex-wrap items-center gap-x-2 px-1 pt-1 text-[13px] text-ink-500 dark:text-ink-400" aria-live="polite">
        {chips.length > 0 && <span>{chips.join(" ")}</span>}
        {heard ? (
          <>
            <span data-testid="quick-line-when">{[heard.repeat && "Every weekday", heard.date && sayDay(heard.date).replace(/^t/, "T"), heard.time && sayTime(heard.time)].filter(Boolean).join(", ")}</span>
            {/* Pressing it must not take the caret out of the line. */}
            <button type="button" className="rounded underline underline-offset-2" onMouseDown={(e) => e.preventDefault()} onClick={() => setAsWords(form.title)}>
              Keep as words
            </button>
          </>
        ) : (
          <span>Enter to add. #tag, !priority and a day work.</span>
        )}
        {onMore && (
          // Pressing it must not close an empty line before it is heard.
          <button type="button" className="ml-auto min-h-7 rounded px-1 font-medium text-ink-900 underline underline-offset-2 dark:text-ink-50" title="The whole form, with this in it" onMouseDown={(e) => e.preventDefault()} onClick={more}>
            More
          </button>
        )}
      </p>
    </div>
  );
}
