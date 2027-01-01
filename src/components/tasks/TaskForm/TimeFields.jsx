// @ts-nocheck
/**
 * @file The "when" of a task: a Date row and a Time row.
 *
 * Owns the auto-bumping of `task_end_time` while the user hasn't chosen an
 * end themselves (via the shared `endTouchedRef`): a new time lasts as long
 * as the last one set by hand (lib/task-length.js), and turning Time off and
 * on again brings back the hours it had.
 *
 * `withEnd={false}` is the subtask form: a start time only, and
 * `task_end_time` is never written (a subtask record has no such field).
 */
import { useRef } from "react";
import { Switch } from "@/components/ui/switch";
import { parseTaskTime } from "@/lib/sort-helpers";
import { endFor, rememberLength } from "@/lib/task-length";
import { endsNextDay } from "../../../../backend/lib/task-times.js";
import TimeInput from "./TimeInput.jsx";
import { DateField, Field } from "./parts.jsx";

/** `fromTitle`: which of the two was read from the title's words, to be marked so. */
export default function TimeFields({ form, setForm, endTouchedRef, withEnd = true, testidPrefix = "task-form", fromTitle = {} }) {
  const timed = !!form.task_time;
  const start = parseTaskTime(form.task_time);
  const end = parseTaskTime(form.task_end_time);
  const overnight = withEnd && start != null && end != null && endsNextDay(start, end);

  // The hours it had when Time was last turned off.
  const hadRef = useRef(null);
  const setTimed = (on) => {
    if (!on) hadRef.current = { task_time: form.task_time, task_end_time: form.task_end_time };
    const had = on ? hadRef.current : null;
    if (endTouchedRef) endTouchedRef.current = !!had?.task_end_time;
    setForm((f) => {
      const from = on ? had?.task_time || "9:00AM" : "";
      return {
        ...f,
        task_time: from,
        ...(withEnd ? { task_end_time: on ? had?.task_end_time || endFor(from) : "" } : {}),
      };
    });
  };

  return (
    <>
      <Field label="Date" hint={!form.due_date && form.task_type === "recurring" ? "A repeating task needs a date." : null}>
        <DateField
          value={form.due_date}
          // Clearing the date clears the time with it — a time needs a day.
          onChange={(next) =>
            setForm((f) => (next ? { ...f, due_date: next } : { ...f, due_date: "", task_time: "", ...(withEnd ? { task_end_time: "" } : {}) }))
          }
          clearLabel={form.source_provider ? undefined : "No date"}
          note={fromTitle.date ? "from the title" : ""}
          testid={`${testidPrefix}-date-trigger`}
          clearTestid={`${testidPrefix}-clear-date`}
        />
      </Field>

      {form.due_date && (
        <Field label="Time">
          <div className="flex min-h-9 flex-wrap items-center gap-x-2.5 gap-y-2">
            <Switch checked={timed} onChange={setTimed} label="Set time" />
            {!timed && <span className="text-sm text-ink-400 dark:text-ink-500">All day</span>}
            {timed && (
              <>
              <div className="flex items-center gap-2">
                <TimeInput
                  label="Start time"
                  value={form.task_time}
                  onChange={(v) =>
                    setForm((f) => ({
                      ...f,
                      task_time: v,
                      ...(withEnd
                        ? { task_end_time: endTouchedRef?.current ? f.task_end_time : endFor(v) }
                        : {}),
                    }))
                  }
                />
                {withEnd && (
                  <>
                    <span className="text-sm text-ink-400 dark:text-ink-500">to</span>
                    <TimeInput
                      label="End time"
                      value={form.task_end_time || endFor(form.task_time)}
                      onChange={(v) => {
                        if (endTouchedRef) endTouchedRef.current = true;
                        rememberLength(form.task_time, v);
                        setForm((f) => ({ ...f, task_end_time: v }));
                      }}
                    />
                  </>
                )}
              </div>
              {overnight && <span className="text-xs text-ink-500 dark:text-ink-400">the next day</span>}
              </>
            )}
            {timed && fromTitle.time && <span className="text-[11px] text-ink-400 dark:text-ink-500">from the title</span>}
          </div>
        </Field>
      )}
    </>
  );
}
