// @ts-nocheck
/**
 * @file The Appearance page: how Zephyrly looks, how it opens, and the
 * order of its places.
 *
 *   Design                today's Zephyrly, or the one before the mountain
 *   Theme                 four views of the hills (ThemeCards.jsx)
 *   Getting around        by the mountain, or by links along the top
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
import { Wind } from "lucide-react";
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
import DesignSection from "./DesignSection";
import Switch from "./SettingsToggle";
import ThemeCards from "./ThemeCards";
import { useSky } from "@/hooks/useSky";
import { fullClock } from "@/lib/day-picture";
import { airShown, climbShown, setAirShown, setClimbShown, setTrainingShown, trainingShown } from "@/lib/climb/shown";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "@/components/nav/useNav";
import LookSection from "./LookSection";
import { ReorderButtons, SettingRow, SettingsSection, settingsHint, settingsTag } from "./parts";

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
  const today = always
    ? `The sun ${always === "day" ? "doesn't set" : "doesn't rise"} there today.`
    : `Today it rises at about ${fullClock(Math.round(sunrise))} and sets at about ${fullClock(Math.round(sunset))}.`;
  return `The sky follows the real sun, worked out from this device's time zone. ${today}`;
}

export default function DefaultsSection() {
  const { sun } = useSky();
  const [navOrder, setNavOrder] = useState(readNavOrder);
  const [hidden, setHidden] = useState(readHiddenViews);
  const [start, setStart] = useState(readStartSettings);
  const [around, setAround] = useState(gettingAround);
  const byMountain = around === "mountain";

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
  const [climb, setClimb] = useState(climbShown);
  const [training, setTraining] = useState(trainingShown);
  const [air, setAir] = useState(airShown);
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
      <DesignSection />

      <SettingsSection label="Theme" footnote={sunSays(sun)}>
        <ThemeCards />
      </SettingsSection>

      <SettingsSection
        label="Getting around"
        footnote={byMountain ? "Every page is a place on the mountain, and a button on each page takes you back out to it. Search and the go-to keys work from anywhere." : "The places are links along the top of the page, and tabs along the bottom on a phone. The mountain is still there, in search."}
      >
        <div className="ds-list">
          <SettingRow label="Get around by">
            <Select value={around} onValueChange={(value) => { if (!value) return; saveGettingAround(value); setAround(value); setStart(readStartSettings()); }}>
              <SelectTrigger className="w-36" aria-label="Get around by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mountain">The mountain</SelectItem>
                <SelectItem value="links">Links</SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>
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
                {[...(byMountain ? [MOUNTAIN] : []), ...places].map((path) => (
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
          {/* On the mountain and the map only, so it has no order to be in. */}
          <div data-testid="place-training" className="flex min-h-[2.75rem] items-center gap-3 py-1.5 pl-4 pr-[4.75rem]">
            <Wind className={cn("h-[18px] w-[18px] shrink-0", training ? "text-ink-500 dark:text-ink-400" : "text-ink-300 dark:text-ink-600")} />
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate text-sm font-medium", training ? "text-ink-900 dark:text-ink-100" : "text-ink-400 dark:text-ink-500")}>Training</span>
              <span className="block truncate text-xs text-ink-500 dark:text-ink-400">Breathing exercises, on the mountain and the map</span>
            </span>
            <Switch checked={training} onChange={(next) => { setTraining(next); setTrainingShown(next); }} label="Show Training" />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        label="The climb"
        footnote="Climb any task on the mountain, with a timer if you want one. Finishing things takes the climber up today's way, and camp, your range and expeditions are up there too. Turned off, all of that and the dog go away. The weather is what's late: it gathers as things pile up and clears as you do them. The season is your own, from this device's time zone."
      >
        <div className="ds-list">
          <SettingRow label="Show the climb">
            <Switch checked={climb} onChange={(next) => { setClimb(next); setClimbShown(next); }} label="Show the climb" />
          </SettingRow>
          <SettingRow label="Weather and seasons">
            <Switch checked={air} onChange={(next) => { setAir(next); setAirShown(next); }} label="Weather and seasons" />
          </SettingRow>
        </div>
      </SettingsSection>
      {climb && <LookSection />}

      <p className={settingsHint}>Everything on this page is kept on this device, so a phone and a laptop can each look and open their own way.</p>
    </>
  );
}
