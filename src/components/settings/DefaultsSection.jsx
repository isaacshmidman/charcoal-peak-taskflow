// @ts-nocheck
/**
 * @file The Appearance page: how Zephyrly looks, how it opens, and the
 * order of its places. Five short groups, then two things for the whole page.
 *
 *   Theme                 four views of the hills (ThemeCards.jsx)
 *   Reading               text size, rows, clock, week (ReadingSection.jsx)
 *   Lists and keys        single-key shortcuts, numbers in the bar
 *   Movement and sound    move less, the sound, the climb and its weather,
 *                         and the climber and the dog, folded (LookSection.jsx)
 *   Places                how to get around, where it opens and in which view,
 *                         which pages are on and in what order (which is also
 *                         the phone's). Tasks' three views sit under it.
 *   Put it all back       every choice here as it came, with Undo
 *   Design                today's Zephyrly, or the one before the mountain
 *
 * All of it is kept on this device (localStorage), so a phone and a
 * laptop can each open their own way. The theme goes through
 * ThemeProvider; the start page and Tasks' view through lib/navigation,
 * which tells the navigation at once; the calendar's view is the
 * `defaultCalendarView` key the Calendar page reads when it opens. Every
 * change can be taken back with z (appearanceReset.js).
 */
import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  HIDEABLE_VIEWS,
  NAV_LABELS,
  TASKS_VIEW_OPTIONS,
  TASK_VIEWS,
  gettingAround,
  isPlaceShown,
  MOUNTAIN,
  readHiddenViews,
  readNavOrder,
  readStartSettings,
  saveGettingAround,
  saveHiddenViews,
  saveStartSettings,
  shownPlaces,
  shownTaskViews,
} from "@/lib/navigation";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import DesignSection from "./DesignSection";
import { CHOICES, Choice, Toggle } from "./ReadingSection";
import Switch from "./SettingsToggle";
import ThemeCards from "./ThemeCards";
import { APPEARANCE_RESET, changeAppearance, putAppearanceBack } from "./appearanceReset";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/ThemeProvider";
import { useSky } from "@/hooks/useSky";
import { sayMinutes } from "@/lib/clock";
import { usePref } from "@/lib/device-prefs";
import { airShown, climbShown, setAirShown, setClimbShown } from "@/lib/climb/shown";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "@/components/nav/useNav";
import LookSection from "./LookSection";
import { DeviceHeading, ReorderButtons, SettingRow, SettingsSection, settingsTag } from "./parts";

/** How many places fit on the phone's tab bar (components/nav/PhoneTabs.jsx). */
const PHONE_TABS = 3;

const CALENDAR_VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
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

/** What "With the day" goes by today, on the person's own clock. */
function sunSays({ sunrise, sunset, always }) {
  if (always) return `The sun ${always === "day" ? "doesn't set" : "doesn't rise"} where you are today.`;
  return `With the day: the sun is up from ${sayMinutes(sunrise)} to ${sayMinutes(sunset)}.`;
}

export default function DefaultsSection() {
  const { sun } = useSky();
  const [navOrder, setNavOrder] = useState(readNavOrder);
  const [hidden, setHidden] = useState(readHiddenViews);
  const [start, setStart] = useState(readStartSettings);
  const [around, setAround] = useState(gettingAround);
  const byMountain = around === "mountain";
  /** @param {string} what @param {{ start?: string, tasksView?: string }} change */
  const saveStart = (what, change) => changeAppearance(what, () => setStart(saveStartSettings(change)));

  // Pages turned on or off. A change that would leave nothing on isn't
  // offered (its switch is disabled), and saveHiddenViews refuses it too.
  const allOff = (next) => HIDEABLE_VIEWS.every((path) => next.includes(path));
  const setShown = (paths, on) => {
    const next = on ? hidden.filter((path) => !paths.includes(path)) : [...new Set([...hidden, ...paths])];
    if (allOff(next)) return;
    const before = hidden;
    setHidden(saveHiddenViews(next));
    if (!on) {
      const path = paths.length === 1 ? paths[0] : "/Active";
      showDeleteToast({
        label: `“${NAV_LABELS[path]}” is only hidden, not deleted`,
        onUndo: () => setHidden(saveHiddenViews(before)),
      });
    }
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
  const [climb, setClimb] = useState(climbShown);
  const [air, setAir] = useState(airShown);
  const [calendarView, setCalendarView] = useState(getSavedCalendarView);
  const theme = useTheme();
  // The clock chosen below is the one the sun's times are written with.
  usePref("clock");

  // Everything put back (or the putting back undone): read it all again.
  useEffect(() => {
    const again = () => {
      setNavOrder(readNavOrder());
      setHidden(readHiddenViews());
      setStart(readStartSettings());
      setAround(gettingAround());
      setClimb(climbShown());
      setAir(airShown());
      setCalendarView(getSavedCalendarView());
    };
    window.addEventListener(APPEARANCE_RESET, again);
    return () => window.removeEventListener(APPEARANCE_RESET, again);
  }, []);

  const putBack = () => {
    const undo = putAppearanceBack(theme);
    showDeleteToast(undo ? { label: "Appearance is back to how it came", onUndo: undo } : { label: "Everything here is already as it came" });
  };

  const moveNav = (idx, dir) => {
    const reordered = [...navOrder];
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= reordered.length) return;
    [reordered[idx], reordered[newIdx]] = [reordered[newIdx], reordered[idx]];
    setNavOrder(reordered);
    changeAppearance("Order of places", () => {
      try { localStorage.setItem("navOrder", JSON.stringify(reordered)); } catch { /* lasts for this visit */ }
      window.dispatchEvent(new Event("navOrderChanged"));
    });
  };

  const saveCalendarView = (value) => {
    const next = CALENDAR_VIEWS.some((view) => view.value === value) ? value : "month";
    setCalendarView(next);
    changeAppearance("Calendar opens as", () => {
      try { localStorage.setItem("defaultCalendarView", next); } catch { /* lasts for this visit */ }
    });
  };

  return (
    <>
      <DeviceHeading />

      <SettingsSection id="set-theme" label="Theme" footnote={sunSays(sun)}>
        <ThemeCards />
      </SettingsSection>

      <SettingsSection label="Reading">
        <div className="ds-list">
          {CHOICES.map((choice) => <Choice key={choice.pref} {...choice} />)}
        </div>
      </SettingsSection>

      <SettingsSection label="Lists and keys">
        <div className="ds-list">
          <Toggle pref="singleKeys" />
          <Toggle pref="barNumbers" />
        </div>
      </SettingsSection>

      <SettingsSection label="Movement and sound">
        <div className="ds-list">
          <Toggle pref="motion" />
          <Toggle pref="doneSound" />
          <SettingRow id="set-climb" label="Show the climb">
            <Switch checked={climb} onChange={(next) => { setClimb(next); changeAppearance("Show the climb", () => setClimbShown(next)); }} label="Show the climb" />
          </SettingRow>
          <SettingRow id="set-weather" label="Weather and seasons" hint="The weather gathers when things are late">
            <Switch checked={air} onChange={(next) => { setAir(next); changeAppearance("Weather and seasons", () => setAirShown(next)); }} label="Weather and seasons" />
          </SettingRow>
        </div>
        {climb && <LookSection />}
      </SettingsSection>

      <SettingsSection label="Places">
        <div id="set-opens" className="ds-list">
          <SettingRow
            id="set-around"
            label="Get around by"
            hint={byMountain ? "Every page is a place on the mountain" : "Links along the top, or tabs along the bottom on a phone"}
          >
            <Select value={around} onValueChange={(value) => { if (!value) return; changeAppearance("Get around by", () => saveGettingAround(value)); setAround(value); setStart(readStartSettings()); }}>
              <SelectTrigger className="w-36" aria-label="Get around by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mountain">The mountain</SelectItem>
                <SelectItem value="links">Links</SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>
          <SettingRow id="set-start" label="Start page">
            <Select value={startShown} onValueChange={(value) => saveStart("Start page", { start: value })}>
              <SelectTrigger className="w-36" aria-label="Start page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[...(byMountain ? [MOUNTAIN] : []), ...places].map((path) => (
                  <SelectItem key={path} value={path}>{NAV_LABELS[path]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
          {taskViews.length > 1 && (
            <SettingRow id="set-tasks-view" label="Tasks opens as">
              <Select value={tasksViewShown} onValueChange={(value) => saveStart("Tasks opens as", { tasksView: value })}>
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
          {isPlaceShown("/Calendar", hidden) && <SettingRow id="set-calendar-view" label="Calendar opens as">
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
        id="places"
        className="scroll-mt-24 !mt-4"
        label="Places and views"
        hint="Off leaves the bar and search; links to it still work."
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

      <div id="set-reset">
        <Button type="button" variant="outline" className="w-full" onClick={putBack}>Put it all back to how it came</Button>
      </div>

      <DesignSection />
    </>
  );
}
