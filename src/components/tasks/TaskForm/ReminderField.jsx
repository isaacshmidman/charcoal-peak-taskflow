// @ts-nocheck
/**
 * @file The task's own reminder, overriding the account's notification
 * settings for this one task. Stored as `task.reminder` — see
 * backend/reminders.js for the format:
 *   ""                use the account default
 *   "none"            no reminder for this task
 *   "before:<min>"    timed tasks: minutes before the start (0 = at start)
 *   "at:<9:00AM>"     all-day tasks: a time of day
 *
 * The choices follow the task: timed tasks get offsets, all-day tasks a
 * time of day. If the task switches between the two, a choice that no
 * longer fits goes back to the default rather than lingering unused.
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { isPushSupported, normalizeNotificationSettings, subscribeCurrentDevice } from "@/lib/notifications";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { parseTaskTime } from "@/lib/sort-helpers";
import { sayTime } from "@/lib/clock";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import TimeInput from "./TimeInput.jsx";
import { Field } from "./parts.jsx";

const TIMED_CHOICES = [
  { value: "before:0", label: "At start" },
  { value: "before:5", label: "5 minutes before" },
  { value: "before:10", label: "10 minutes before" },
  { value: "before:15", label: "15 minutes before" },
  { value: "before:30", label: "30 minutes before" },
  { value: "before:60", label: "1 hour before" },
  { value: "before:120", label: "2 hours before" },
  { value: "before:1440", label: "1 day before" },
];

const DEFAULT_AT_TIME = "9:00AM";

/** The reminder last chosen on this device, one for timed tasks and one for all-day ones. */
const LAST_KEY = "lastReminder";

function readLast() {
  try {
    return JSON.parse(window.localStorage.getItem(LAST_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

/** @param {string} value  "before:10" or "at:9:00AM"; anything else is no choice to repeat */
function rememberReminder(value) {
  const kind = value.startsWith("before:") ? "timed" : value.startsWith("at:") ? "allDay" : "";
  if (!kind) return;
  try {
    window.localStorage.setItem(LAST_KEY, JSON.stringify({ ...readLast(), [kind]: value }));
  } catch { /* storage is off: nothing is offered next time */ }
}

/** "10 minutes before", "At 9:00 AM", or "" for a value that isn't a choice here. */
function reminderWords(value) {
  if (value.startsWith("at:")) return `At ${sayTime(value.slice(3))}`;
  return TIMED_CHOICES.find((c) => c.value === value)?.label || "";
}

/** What "Default" means right now, from the account's settings. */
export function describeDefaultReminder(settings, isTimed) {
  if (!settings.enabled) return "reminders off";
  if (!isTimed) return settings.allDayEnabled ? `at ${sayTime(settings.allDayTime)}` : "none";
  const offset = settings.timedOffsetMinutes;
  if (!offset) return "at start";
  const abs = Math.abs(offset);
  const amount =
    abs % 1440 === 0 ? `${abs / 1440} day${abs === 1440 ? "" : "s"}`
      : abs % 60 === 0 ? `${abs / 60} hour${abs === 60 ? "" : "s"}`
        : `${abs} min`;
  return `${amount} ${offset < 0 ? "before" : "after"}`;
}

/** Whether a stored rule makes sense for a timed / all-day task. */
export function reminderFits(value, isTimed) {
  if (!value || value === "none") return true;
  return isTimed ? value.startsWith("before:") : value.startsWith("at:");
}

/**
 * Reminders turned on from where they are wanted: the browser is asked right
 * here, and `toSettings` is only for when it has said no, or can't at all
 * (Settings says what to do then). Returns what to say when nothing changed.
 */
function useTurnOn(data, settings, toSettings) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const turnOn = async () => {
    if (!online) { setSaid("You're offline. Turn them on once you're back."); return; }
    if (!isPushSupported() || Notification.permission === "denied" || !data?.available || !data.vapidPublicKey) { toSettings(); return; }
    setBusy(true);
    setSaid("");
    try {
      // Asked first, while this still counts as the person's press.
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission === "denied") { toSettings(); return; }
      if (permission !== "granted") { setSaid("Your browser hasn't allowed them yet."); return; }
      const subscription = await subscribeCurrentDevice(data.vapidPublicKey);
      await apiClient.notifications.subscribe(subscription.toJSON ? subscription.toJSON() : subscription);
      const saved = await apiClient.notifications.updateSettings({ ...settings, enabled: true });
      queryClient.setQueryData(["notificationSettings"], (old) => ({ ...old, ...saved }));
    } catch (error) {
      setSaid(error?.message || "Couldn't turn them on just now.");
    } finally {
      setBusy(false);
    }
  };
  return { turnOn, busy, said };
}

export default function ReminderField({ form, setForm, onTurnOn }) {
  const isTimed = parseTaskTime(form.task_time) != null;
  const value = form.reminder || "";
  const fits = reminderFits(value, isTimed);

  // Switched between timed and all-day: the old choice no longer applies.
  useEffect(() => {
    if (!fits) setForm((f) => ({ ...f, reminder: "" }));
  }, [fits, setForm]);

  const { data } = useQuery({
    queryKey: ["notificationSettings"],
    queryFn: () => apiClient.notifications.getSettings(),
  });
  const settings = normalizeNotificationSettings(data?.settings || {}, { defaulted: !data?.settings });
  // Only once the server has said so: not while it is still being asked.
  const off = !!data && !settings.enabled;
  const { turnOn, busy, said } = useTurnOn(data, settings, onTurnOn);

  // Radix Select can't use "" as a value.
  const selected = !fits || !value ? "default" : value.startsWith("at:") ? "at" : value;
  // Read once as the form opens, so the list doesn't reorder itself mid-choice.
  const [last] = useState(readLast);
  const again = String((isTimed ? last.timed : last.allDay) || "");
  const againWords = reminderFits(again, isTimed) ? reminderWords(again) : "";
  const atTime = value.startsWith("at:") ? value.slice(3) : DEFAULT_AT_TIME;

  // Radix's hidden native <select> can report "" as the form opens, before
  // the options register — that's not a choice, so it must not wipe the
  // saved reminder.
  const choose = (next) => {
    if (!next) return;
    const reminder = next === "default" ? "" : next === "last" ? again : next === "at" ? `at:${atTime}` : next;
    rememberReminder(reminder);
    setForm((f) => ({ ...f, reminder }));
  };

  if (off && onTurnOn) {
    return (
      <Field label="Reminder" data-testid="task-form-reminder" hint={said ? <span role="status">{said}</span> : null}>
        <div className="flex min-h-9 flex-wrap items-center gap-x-3">
          <span className="text-sm text-ink-400 dark:text-ink-500">Off</span>
          <button type="button" onClick={turnOn} disabled={busy} className="disabled:opacity-60 text-sm font-medium text-ink-800 underline underline-offset-2 dark:text-ink-100">
            Turn on reminders
          </button>
        </div>
      </Field>
    );
  }

  return (
    <Field
      label="Reminder"
      data-testid="task-form-reminder"
      hint={off ? "Notifications are off, so nothing will be sent. Turn them on in Settings." : null}
    >
      <div className="flex items-center gap-2">
        <Select value={selected} onValueChange={choose}>
          <SelectTrigger className="min-w-0 flex-1" aria-label="Reminder">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {/* Offered first, unless it is what's chosen already. */}
            {againWords && again !== value && (
              <>
                <SelectItem value="last">{againWords}, as last time</SelectItem>
                <SelectSeparator />
              </>
            )}
            <SelectItem value="default">Default ({describeDefaultReminder(settings, isTimed)})</SelectItem>
            <SelectItem value="none">No reminder</SelectItem>
            {isTimed
              ? TIMED_CHOICES.filter((c) => c.value !== again || again === value).map((c) => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))
              : <SelectItem value="at">At a time…</SelectItem>}
          </SelectContent>
        </Select>
        {selected === "at" && (
          <TimeInput label="Reminder time" value={atTime} onChange={(t) => choose(`at:${t}`)} />
        )}
      </div>
    </Field>
  );
}
