// @ts-nocheck
/**
 * @file The Priority row — or, for an item that came from a connected
 * calendar, the name of that calendar (it has no priority of its own).
 */
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import Flag from "@/components/tasks/Flag";
import { hexToRgba } from "@/lib/colors";
import { Field } from "./parts.jsx";
import { keepCaret } from "./keep-caret.js";
import { pickClass } from "./pick-class.js";

/** The last row of the list: not a priority. */
const EDIT = "edit-priorities";

export default function PriorityField({
  form,
  setForm,
  priorities,
  isExternal,
  sourceCalendarName,
  sourceColorHex,
  sourceProvider,
  onEdit,
  chips = false,   // a phone's new task: flags to press, and the keyboard stays
}) {
  if (isExternal) {
    return (
      <Field label="Calendar">
        <div
          className="flex h-9 items-center gap-2 text-sm text-ink-700 dark:text-ink-200"
          title={`${sourceCalendarName} (${sourceProvider})`}
        >
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-ink-200 bg-ink-400 dark:border-night-line-strong"
            style={sourceColorHex ? { backgroundColor: sourceColorHex, borderColor: hexToRgba(sourceColorHex, 0.6) || undefined } : undefined}
          />
          <span className="truncate">{sourceCalendarName}</span>
        </div>
      </Field>
    );
  }

  if (chips) {
    return (
      <Field label="Priority">
        <div className="flex min-h-9 flex-wrap items-center gap-1" data-testid="task-form-priority" onMouseDown={keepCaret}>
          {priorities.map((p) => (
            <button key={p.id} type="button" aria-pressed={form.priority_id === p.id} className={cn(pickClass, "gap-1 px-2")} onClick={() => setForm((f) => ({ ...f, priority_id: p.id }))}>
              <Flag silent priority={p} />
              <span dir="auto">{p.name}</span>
            </button>
          ))}
          {onEdit && (
            <button type="button" aria-label="Edit priorities" className="min-h-9 px-0.5 text-xs font-medium text-ink-500 underline underline-offset-2 dark:text-ink-400" onClick={onEdit}>
              Edit
            </button>
          )}
        </div>
      </Field>
    );
  }

  return (
    <Field label="Priority">
      <Select
        value={form.priority_id}
        // Radix's hidden native <select> can report "" as the form opens.
        onValueChange={(v) => {
          if (v === EDIT) onEdit();
          else if (v) setForm((f) => ({ ...f, priority_id: v }));
        }}
      >
        <SelectTrigger aria-label="Priority" data-testid="task-form-priority">
          <SelectValue placeholder="None" />
        </SelectTrigger>
        <SelectContent>
          {priorities.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              <span className="flex items-center gap-2">
                <Flag silent priority={p} />
                {p.name}
              </span>
            </SelectItem>
          ))}
          {onEdit && (
            <>
              <SelectSeparator />
              <SelectItem value={EDIT}>Edit priorities</SelectItem>
            </>
          )}
        </SelectContent>
      </Select>
    </Field>
  );
}
