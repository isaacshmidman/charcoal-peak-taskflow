// @ts-nocheck
/**
 * @file The Appearance page: how Zephyrly looks, how it opens, and the
 * order of its places.
 *
 *   Theme                 four pictures of the app: with the day, system, light, dark
 *   When Zephyrly opens   the page it starts on, and the view each place
 *                         with more than one view (Tasks, Calendar) opens in
 *   Places and views      which pages are on, and the navigation's
 *                         order (which is also the phone's). Tasks' three views
 *                         sit under it, each with its own switch.
 *
 * All of it is kept on this device (localStorage), so a phone and a
 * laptop can each open their own way. The theme goes through
 * ThemeProvider; the start page and Tasks' view through lib/navigation,
 * which tells the navigation at once; the calendar's view is the
 * `defaultCalendarView` key the Calendar page reads when it opens.
 */
import { useState } from "react";
import { Check } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  HIDEABLE_VIEWS,
  NAV_LABELS,
  TASKS_VIEW_OPTIONS,
  TASK_VIEWS,
  isPlaceShown,
  readHiddenViews,
  readNavOrder,
  readStartSettings,
  saveHiddenViews,
  saveStartSettings,
  shownPlaces,
  shownTaskViews,
} from "@/lib/navigation";
import Switch from "./SettingsToggle";
import { useSky } from "@/hooks/useSky";
import { fullClock } from "@/lib/day-picture";
import { useTheme } from "@/lib/ThemeProvider";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "@/components/nav/useNav";
import { ReorderButtons, SettingRow, SettingsSection, settingsHint, settingsTag } from "./parts";

/** How many places fit on the phone's tab bar (components/nav/PhoneTabs.jsx). */
const PHONE_TABS = 3;

const CALENDAR_VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

const THEMES = [
  { value: "sun", label: "With the day", says: "Dark after sunset" },
  { value: "system", label: "System", says: "Matches device" },
  { value: "light", label: "Light", says: "Always light" },
  { value: "dark", label: "Dark", says: "Always dark" },
];

/** What each view of Tasks is, in a few words, under its name. */
const TASK_VIEW_SAYS = {
  "/Active": "Every open task, as a list",
  "/Groupings": "Open tasks in columns",
  "/Completed": "Finished tasks",
};

const LAST_ONE = "At least one page stays on";

function getSavedCalendarView() {
  try {
    const saved = localStorage.getItem("defaultCalendarView");
    if (CALENDAR_VIEWS.some((view) => view.value === saved)) return saved;
  } catch { /* unreadable: month */ }
  return "month";
}

/**
 * A small picture of the app in one theme: the hills with the sun or the
 * moon over them, and the page beside. Its colours are the theme's own
 * and stay put whichever theme the page around it is in, which is the
 * point of it.
 */
function ThemePicture({ dark }) {
  const c = dark
    ? { sky: "#05131a", low: "#173543", far: "#2a5160", near: "#0f2a37", paper: "#0d2430", ink: "#e9f3ee", line: "#2c4d5a", orb: "#f2ead2" }
    : { sky: "#a6d2e0", low: "#e4f1dc", far: "#7fb4b6", near: "#10414b", paper: "#f1f5ef", ink: "#062a33", line: "#b9d0cd", orb: "#ffbf2e" };
  return (
    <svg aria-hidden viewBox="0 0 120 80" preserveAspectRatio="xMinYMid slice" className="h-full min-w-0 flex-1" style={{ background: c.paper }}>
      <path d="M0 0H44V80H0z" fill={c.sky} />
      <path d="M0 30H44V80H0z" fill={c.low} opacity=".55" />
      <circle cx="25" cy="22" r="7.5" fill={c.orb} />
      {dark && <circle cx="28.5" cy="19.5" r="6.4" fill={c.sky} />}
      <path d="M0 52C8 40 14 44 22 49S36 38 44 44V80H0z" fill={c.far} />
      <path d="M0 66C12 56 24 68 44 58V80H0z" fill={c.near} />
      <path d="M54 15h25" stroke={c.ink} strokeWidth="5" strokeLinecap="round" />
      {[32, 47, 62].map((y, i) => (
        <g key={y}>
          <circle cx="55" cy={y} r="3.6" fill={i === 0 ? "#ffbf2e" : "none"} stroke={i === 0 ? "#ffbf2e" : c.ink} strokeWidth="1.4" />
          <path d={`M65 ${y}h${[34, 26, 38][i]}`} stroke={c.line} strokeWidth="3.4" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

/** What "With the day" goes by today, on the person's own clock. */
function sunSays({ sunrise, sunset, always }) {
  const today = always
    ? `The sun ${always === "day" ? "doesn't set" : "doesn't rise"} there today.`
    : `Today it rises at about ${fullClock(Math.round(sunrise))} and sets at about ${fullClock(Math.round(sunset))}.`;
  return `The sky follows the real sun, worked out from this device's time zone. ${today}`;
}

export default function DefaultsSection() {
  const { appearance, setAppearance } = useTheme();
  const { sun } = useSky();
  const [navOrder, setNavOrder] = useState(readNavOrder);
  const [hidden, setHidden] = useState(readHiddenViews);
  const [start, setStart] = useState(readStartSettings);

  // Pages turned on or off. A change that would leave nothing on isn't
  // offered (its switch is disabled), and saveHiddenViews refuses it too.
  const allOff = (next) => HIDEABLE_VIEWS.every((path) => next.includes(path));
  const setShown = (paths, on) => {
    const next = on ? hidden.filter((path) => !paths.includes(path)) : [...new Set([...hidden, ...paths])];
    if (allOff(next)) return;
    setHidden(saveHiddenViews(next));
  };
  const canTurnOff = (paths) => !allOff([...new Set([...hidden, ...paths])]);

  const places = shownPlaces(navOrder, hidden);
  const taskViews = shownTaskViews(hidden);
  const taskPaths = TASK_VIEWS.map((view) => view.path);
  // What the app will really do, when a chosen page has been turned off.
  const startShown = isPlaceShown(start.start, hidden) ? start.start : places[0];
  const tasksViewShown = taskViews.some((view) => view.path === TASKS_VIEW_OPTIONS.find((o) => o.value === start.tasksView)?.path)
    ? start.tasksView
    : TASKS_VIEW_OPTIONS.find((o) => o.path === taskViews[0]?.path)?.value;
  const [calendarView, setCalendarView] = useState(getSavedCalendarView);

  const moveNav = (idx, dir) => {
    const reordered = [...navOrder];
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= reordered.length) return;
    [reordered[idx], reordered[newIdx]] = [reordered[newIdx], reordered[idx]];
    setNavOrder(reordered);
    try { localStorage.setItem("navOrder", JSON.stringify(reordered)); } catch { /* lasts for this visit */ }
    window.dispatchEvent(new Event("navOrderChanged"));
  };

  const saveCalendarView = (value) => {
    const next = CALENDAR_VIEWS.some((view) => view.value === value) ? value : "month";
    setCalendarView(next);
    try { localStorage.setItem("defaultCalendarView", next); } catch { /* lasts for this visit */ }
  };

  return (
    <>
      <SettingsSection label="Theme" footnote={sunSays(sun)}>
        <div role="group" aria-label="Theme" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {THEMES.map((theme) => {
            const chosen = appearance === theme.value;
            return (
              <button
                key={theme.value}
                type="button"
                aria-pressed={chosen}
                aria-label={`${theme.label} theme`}
                data-testid={`theme-${theme.value}`}
                onClick={() => setAppearance(theme.value)}
                className={cn(
                  "group flex min-w-0 flex-col rounded-[1.25rem] border-2 bg-surface-card p-1.5 text-left outline-none transition-colors",
                  chosen
                    ? "border-ink-900 dark:border-sun-400"
                    : "border-border-hairline hover:border-ink-300 focus-visible:border-ink-400 dark:hover:border-night-line-bold dark:focus-visible:border-ink-500",
                )}
              >
                <span className="flex h-[4.5rem] overflow-hidden rounded-[0.9rem]">
                  {theme.value === "system" || theme.value === "sun" ? (
                    <>
                      <ThemePicture dark={false} />
                      <ThemePicture dark />
                    </>
                  ) : (
                    <ThemePicture dark={theme.value === "dark"} />
                  )}
                </span>
                <span className="flex items-start justify-between gap-1.5 px-1 pb-0.5 pt-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink-900 dark:text-ink-100">{theme.label}</span>
                    <span className="mt-0.5 block text-xs text-ink-500 dark:text-ink-400">{theme.says}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                      chosen ? "bg-ink-900 text-ink-50 dark:bg-sun-400 dark:text-ink-950" : "border border-border-strong",
                    )}
                  >
                    {chosen && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        label="When Zephyrly opens"
        footnote="Tasks and Calendar open in the view chosen here from the top of the page, the phone's tabs and the keyboard. The switch at the top of each page still changes the view."
      >
        <div className="ds-list">
          <SettingRow label="Start page">
            <Select value={startShown} onValueChange={(value) => setStart(saveStartSettings({ start: value }))}>
              <SelectTrigger className="w-36" aria-label="Start page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {places.map((path) => (
                  <SelectItem key={path} value={path}>{NAV_LABELS[path]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
          {taskViews.length > 1 && (
            <SettingRow label="Tasks opens as">
              <Select value={tasksViewShown} onValueChange={(value) => setStart(saveStartSettings({ tasksView: value }))}>
                <SelectTrigger className="w-36" aria-label="Tasks opens as">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASKS_VIEW_OPTIONS.filter((view) => taskViews.some((shown) => shown.path === view.path)).map((view) => (
                    <SelectItem key={view.value} value={view.value}>{view.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingRow>
          )}
          {isPlaceShown("/Calendar", hidden) && <SettingRow label="Calendar opens as">
            <Select value={calendarView} onValueChange={saveCalendarView}>
              <SelectTrigger className="w-36" aria-label="Calendar opens as">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CALENDAR_VIEWS.map((view) => (
                  <SelectItem key={view.value} value={view.value}>{view.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>}
        </div>
      </SettingsSection>

      <SettingsSection
        label="Places and views"
        hint={`Turn off anything you don't use. It leaves the navigation, the phone's tabs, search and the go-to keys, but a link to it still works. What's on is listed in this order; on a phone the first ${PHONE_TABS === 3 ? "three" : PHONE_TABS} are the tabs along the bottom and the rest are under More.`}
      >
        <div className="ds-list" data-testid="nav-order">
          {navOrder.map((path, idx) => {
            const Icon = NAV_ICONS[path];
            const isTasks = path === "/Active";
            const on = isPlaceShown(path, hidden);
            const own = isTasks ? taskPaths : [path];
            const offAllowed = canTurnOff(own);
            const label = NAV_LABELS[path] || path;
            return (
              <div key={path} data-testid={`place-${path.slice(1)}`}>
                <div className="flex min-h-[2.75rem] items-center gap-3 py-1.5 pl-4 pr-2">
                  {Icon ? <Icon className={cn("h-[18px] w-[18px] shrink-0", on ? "text-ink-500 dark:text-ink-400" : "text-ink-300 dark:text-ink-600")} /> : null}
                  <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", on ? "text-ink-900 dark:text-ink-100" : "text-ink-400 dark:text-ink-500")}>{label}</span>
                  {on && places.indexOf(path) > -1 && places.indexOf(path) < PHONE_TABS && <span className={settingsTag}>Phone tab</span>}
                  <span title={on && !offAllowed ? LAST_ONE : undefined}>
                    <Switch
                      checked={on}
                      disabled={on && !offAllowed}
                      onChange={(next) => setShown(own, next)}
                      label={`Show ${label}`}
                    />
                  </span>
                  <ReorderButtons
                    name={label}
                    onUp={() => moveNav(idx, -1)}
                    onDown={() => moveNav(idx, 1)}
                    first={idx === 0}
                    last={idx === navOrder.length - 1}
                  />
                </div>
                {isTasks && (
                  <div role="group" aria-label="Views of Tasks" className="pb-1.5">
                    {TASK_VIEWS.map((view) => {
                      const viewOn = !hidden.includes(view.path);
                      const viewOffAllowed = canTurnOff([view.path]);
                      return (
                        <div key={view.path} className="flex min-h-[2.5rem] items-center gap-3 py-1 pl-[3.25rem] pr-[4.75rem]">
                          <span className="min-w-0 flex-1">
                            <span className={cn("block truncate text-[13px] font-medium", viewOn ? "text-ink-800 dark:text-ink-200" : "text-ink-400 dark:text-ink-500")}>{view.label}</span>
                            <span className="block truncate text-xs text-ink-500 dark:text-ink-400">{TASK_VIEW_SAYS[view.path]}</span>
                          </span>
                          <span title={viewOn && !viewOffAllowed ? LAST_ONE : undefined}>
                            <Switch
                              checked={viewOn}
                              disabled={viewOn && !viewOffAllowed}
                              onChange={(next) => setShown([view.path], next)}
                              label={`Show Tasks: ${view.label.toLowerCase()}`}
                            />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SettingsSection>

      <p className={settingsHint}>Everything on this page is kept on this device, so a phone and a laptop can each look and open their own way.</p>
    </>
  );
}
