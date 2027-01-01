// @ts-nocheck
/**
 * @file ⌘K command palette — the deferred half of the keyboard-shortcut
 * system, built on the same event bus. One input: actions (emitted as
 * SHORTCUT_EVENTS the current page already subscribes to), navigation
 * (the same map the g-sequences use), and everything a person keeps: open
 * and finished tasks, calendar events, tags, notes, and the sections of
 * Settings. Whatever was typed can also be made into a new task or note: a
 * whole task, with its day, time, #tags and !priority (lib/search-new-task.js),
 * added at once with Enter, or opened in its form with Shift+Enter. What
 * matches in Recently deleted comes last.
 *
 * It looks like what it does: a lighthouse at night, its beam on whatever
 * is being looked for.
 *
 * A task opens over whatever page is open (lib/task-window.js), and Mod+Enter
 * marks it done from here. A day typed ("friday") offers that day in the
 * calendar, and a setting is gone to by its own row, from the same list Settings' own
 * search reads (lib/settings-sections.js).
 * What was chosen before for the same letters comes first.
 *
 * Recents: the last 8 executed command keys in localStorage. Task
 * selections are not recented (ids go stale).
 */
import { noteName } from "@/lib/note-name";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CalendarRange, CheckCircle2, Circle, Dog, Flag as FlagIcon, Hash, House, LayoutGrid, ListTodo, Map as MapIcon, Mountain, MountainSnow, NotebookPen, Plus, RefreshCw, Search, Settings, SlidersHorizontal, Sun, Tent, Trash2 } from "lucide-react";
import { format } from "date-fns/format";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ClearButton } from "@/components/ui/clear-button";
import { SHORTCUT_EVENTS, emitShortcut, isMacLike } from "@/lib/shortcuts";
import { fuzzyFilter, fuzzyScore } from "@/lib/fuzzy";
import { isGoToShown, isViewShown, placePath, readHiddenViews, tagsPath, tagsShown } from "@/lib/navigation";
import { excludeExternalEvents, isExternalEvent } from "@/lib/task-filters";
import { searchTasks } from "@/lib/search-tasks";
import { findSettings, sectionName, settingsPath, SETTINGS_SECTIONS } from "@/lib/settings-sections";
import { newNote, newTask } from "@/lib/new-thing";
import { openNewTask, openTask } from "@/lib/task-window";
import { readNewTask } from "@/lib/search-new-task";
import { lightRow } from "@/lib/light-row";
import { everydayPriorityId } from "@/lib/everyday-priority";
import { endFor } from "@/lib/task-length";
import { useKeepTags } from "@/hooks/useKeepTags";
import { truncateToastTitle } from "@/hooks/useDeleteWithUndo";
import { useNavCounts } from "@/components/nav/useNav";
import { useTaskActions } from "@/hooks/useTaskActions";
import { parseWhen } from "@/lib/title-when";
import { chosenBefore, rememberChosen } from "@/lib/palette-memory";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { useTodayStart } from "@/hooks/useTodayStart";
import { taskPagePath } from "@/hooks/useTagFilter";
import { skyNow } from "@/hooks/useSky";
import { apiClient } from "@/api/apiClient";
import Flag from "@/components/tasks/Flag";
import { Ridge, Stars } from "@/components/sky/Scene";
import { askDog, findsFor, notToday } from "@/lib/climb/fetch";
import { unfoldMap } from "@/lib/climb/unfold";
import { climbShown } from "@/lib/climb/shown";
import { BOARD_PATH, CAMP_PATH, climbPath, RANGE_PATH, setOffPath, TODAY_PATH } from "@/lib/world/parts";
import { onSearchEverything } from "@/lib/search-everything";
import { dayLabel, lateLabel, toDateStr } from "@/lib/dates";
import { skyVars } from "@/lib/sky";
import { cn } from "@/lib/utils";

const RECENTS_KEY = "commandPaletteRecents";
/** Opened again within this long, the last words are still there, selected. */
const WORDS_KEPT_MS = 2 * 60 * 1000;

const NAV_COMMANDS = [
  { key: "nav:/Mountain", label: "Go to the mountain", icon: MountainSnow, path: "/Mountain" },
  { key: "nav:/Home", label: "Go to Home", icon: House, path: "/Home" },
  { key: "nav:/Today", label: "Go to Today", icon: Sun, path: "/Today" },
  { key: "nav:/Active", label: "Go to Tasks", icon: ListTodo, path: "/Active" },
  { key: "nav:/Groupings", label: "Go to Tasks: board", icon: LayoutGrid, path: "/Groupings" },
  { key: "nav:/Calendar", label: "Go to Calendar", icon: CalendarDays, path: "/Calendar" },
  { key: "nav:/Completed", label: "Go to Tasks: completed", icon: CheckCircle2, path: "/Completed" },
  { key: "nav:/RecentlyDeleted", label: "Go to Recently deleted", icon: Trash2, path: "/RecentlyDeleted" },
  { key: "nav:/Notes", label: "Go to Notes", icon: NotebookPen, path: "/Notes" },
  { key: "nav:climb", label: "Pick something to climb (focus timer)", icon: Mountain, path: climbPath() },
  { key: "nav:today-up", label: "Stand on today's way up", icon: Mountain, path: TODAY_PATH },
  { key: "nav:camp", label: "Go to camp: end the day", icon: Tent, path: CAMP_PATH },
  { key: "nav:range", label: "Go to your range: metres so far", icon: MountainSnow, path: RANGE_PATH },
  { key: "nav:expeditions", label: "Go to expeditions: big goals", icon: FlagIcon, path: BOARD_PATH },
  { key: "nav:set-off", label: "Plan an expedition", icon: FlagIcon, path: setOffPath() },
  { key: "nav:/Settings", label: "Go to Settings", icon: Settings, path: "/Settings" },
];

// Actions only appear on routes whose page subscribes to the event (or,
// for one that works anywhere, while `shown` says so).
const ACTION_COMMANDS = [
  {
    key: "action:new-task",
    label: "New task",
    icon: Plus,
    shown: () => true,
    run: ({ path }) => newTask(path),
  },
  {
    key: "action:new-note",
    label: "New note",
    icon: NotebookPen,
    shown: () => isViewShown("/Notes"),
    run: ({ navigate, path }) => newNote(navigate, path),
  },
  {
    // With the climb off there is no dog to bring it: the first pick opens.
    key: "action:fetch",
    label: "What next?",
    icon: Dog,
    shown: () => true,
    run: ({ pickNext }) => (climbShown() ? askDog() : pickNext()),
  },
  {
    key: "action:map",
    label: "Unfold the map",
    icon: MapIcon,
    shown: () => true,
    run: unfoldMap,
  },
  {
    key: "action:search",
    label: "Search this page",
    icon: Search,
    routes: ["/Today", "/Active", "/Groupings", "/Calendar", "/Completed", "/Notes"],
    run: () => emitShortcut(SHORTCUT_EVENTS.search),
  },
  {
    key: "action:calendar-sync",
    label: "Sync calendars now",
    icon: RefreshCw,
    routes: ["/Calendar"],
    run: () => emitShortcut(SHORTCUT_EVENTS.calendarSync),
  },
];

/** From the start of a word: "art" is not asking for "start page". */
const ASKED_FOR = 70;

/**
 * The settings that answer to what was typed: single rows first, found as
 * Settings' own search finds them, then whole sections that have no row of
 * their own among them.
 */
function settingsFor(query) {
  if (query.length < 2) return [];
  const rows = findSettings(query)
    .filter((item) => item.part)
    .map((item) => ({
      key: `setting:${item.section}:${item.label}`,
      label: `Settings: ${item.label}`,
      note_end: sectionName(item.section),
      icon: SlidersHorizontal,
      to: item.section ? settingsPath(item.section, { part: item.part }) : `/Settings?${new URLSearchParams({ part: item.part })}`,
      lit: true,
      section: item.section,
    }));
  const best = (section) => Math.max(...[section.label, ...section.words].map((name) => fuzzyScore(query, name)));
  const sections = SETTINGS_SECTIONS
    .filter((section) => !rows.some((row) => row.section === section.id) && best(section) >= ASKED_FOR)
    .sort((a, b) => best(b) - best(a))
    .map((section) => ({ key: `settings:${section.id}`, label: `Settings: ${section.label}`, icon: SlidersHorizontal, to: settingsPath(section.id) }));
  return [...rows, ...sections].slice(0, 4);
}

/** The day typed ("tomorrow", "dec 18"), offered in the calendar. */
function dayFor(query) {
  // The parser reads a day at the end of a title, so it is given one.
  const read = parseWhen(`x ${query}`, new Date());
  if (!read || read.title !== "x" || !read.date || read.time) return [];
  return [{
    key: `day:${read.date}`,
    label: `Open ${dayFinished(`${read.date}T12:00`)} in the calendar`,
    icon: CalendarDays,
    to: `/Calendar?date=${read.date}&view=day`,
  }];
}

/** "Fri, Dec 18", with the year when it isn't this one. */
const dayFinished = (at) => {
  const day = new Date(at);
  if (Number.isNaN(day.getTime())) return "";
  return format(day, day.getFullYear() === new Date().getFullYear() ? "EEE, MMM d" : "EEE, MMM d, yyyy");
};

/** Coming events first, the nearest first; then the ones gone by, the latest first. */
function byComing(today) {
  return (a, b) => {
    const [x, y] = [a.due_date || "", b.due_date || ""];
    if ((x >= today) !== (y >= today)) return x >= today ? -1 : 1;
    return x >= today ? x.localeCompare(y) : y.localeCompare(x);
  };
}

function loadRecents() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTS_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function pushRecent(key) {
  try {
    const next = [key, ...loadRecents().filter((k) => k !== key)].slice(0, 8);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {}
}

/** It is always the middle of the night in here. */
const NIGHT = skyVars(0, { sunrise: 420, sunset: 1020, dawn: 390, dusk: 1050, always: null }, true);

/** The first place the words typed appear in `text`, under a sun-yellow line. */
function Found({ text, query }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent text-inherit underline decoration-sun-400 decoration-[3px] underline-offset-4">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** The words of a note around what was typed, when its title doesn't have it. */
function around(note, query) {
  const text = (note.content_text || "").replace(/\s+/g, " ");
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0 || (note.title || "").toLowerCase().includes(query.toLowerCase())) return "";
  const from = Math.max(0, at - 24);
  return `${from ? "…" : ""}${text.slice(from, at + query.length + 40)}`;
}

/** The light, and the hill it stands on. */
function Lighthouse() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <Stars />
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <linearGradient id="beam" x1="1" y1="1" x2="0.1" y2="0">
          <stop offset="0" stopColor="#ffe08a" stopOpacity=".34" />
          <stop offset="1" stopColor="#ffe08a" stopOpacity=".03" />
        </linearGradient>
        <path d="M1004 712L-260 -120L420 -260z" fill="url(#beam)" />
      </svg>
      <div className="land land-4 absolute inset-x-0 bottom-0 h-[9vh]">
        <Ridge on={4} seed={13} height={90} trees={26} treeHeight={44} />
      </div>
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <path d="M992 850L997 722H1011L1016 850z" fill="var(--edge-3)" />
        <path d="M994 722h20v-20h-20zM991 702h26l-13-13z" fill="var(--hill-5)" />
        <circle cx="1004" cy="712" r="34" fill="#ffc84a" opacity=".16" />
        <circle cx="1004" cy="712" r="18" fill="#ffc84a" opacity=".3" />
        <rect x="997.5" y="705.5" width="13" height="13" rx="2" fill="#ffd767" />
      </svg>
      <div className="land land-5 absolute inset-x-0 bottom-0 h-[3vh]">
        <Ridge on={5} seed={6} height={64} trees={20} treeHeight={36} />
      </div>
    </div>
  );
}

export default function CommandPalette({ open, onOpenChange }) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Asked for from a page whose own search found nothing: open with its words.
  const asked = useRef("");
  useEffect(() => onSearchEverything((words) => { asked.current = words; onOpenChange(true); }), [onOpenChange]);

  const closedAt = useRef(0);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) closedAt.current = Date.now();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    if (asked.current) setQuery(asked.current);
    else if (Date.now() - closedAt.current > WORDS_KEPT_MS) setQuery("");
    asked.current = "";
    setActiveIndex(0);
    // Selected, so typing replaces what was there.
    setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 30);
  }, [open]);

  const path = location.pathname;
  const notesShown = isViewShown("/Notes");
  const { data: notes } = useQuery({
    queryKey: ["notes"],
    queryFn: () => apiClient.entities.Note.list("-updated_date", 500),
    enabled: open && notesShown,
  });
  const { data: allTasks } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
    enabled: open,
  });
  const { data: deletedTasks } = useQuery({
    queryKey: ["deletedTasks"],
    queryFn: () => apiClient.entities.DeletedTask.list("-deleted_at", 500),
    enabled: open,
    select: excludeExternalEvents,
  });
  const { data: deletedNotes } = useQuery({
    queryKey: ["deletedNotes"],
    queryFn: () => apiClient.entities.DeletedNote.list("-deleted_at", 500),
    enabled: open && notesShown,
  });
  const { data: priorities } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
    enabled: open,
  });
  const keepTags = useKeepTags();
  const { tags } = useNavCounts();
  const { hidden: hiddenCalendars } = useCalendarOrderState();
  const todayStart = useTodayStart();
  const actions = useTaskActions();

  /** Add what was written, without leaving where one is. */
  const addTask = ({ title, fields }) => {
    const worn = fields.tags || [];
    const time = fields.task_time || "";
    const making = actions.createTask({
      title, description: "", status: "todo", task_type: "one_time", recurrence: "none", reminder: "",
      task_time: time, task_end_time: time ? endFor(time) : "",
      ...fields,
      priority_id: fields.priority_id || everydayPriorityId(priorities || []),
      tags: worn,
    });
    keepTags(worn);
    const name = truncateToastTitle(title);
    making.then((made) => {
      if (!made?.id) return;
      lightRow(made.id, { scroll: false });
      showDeleteToast({
        label: `Added “${name}”`,
        undone: `“${name}” taken away again`,
        onUndo: () => actions.deleteTask(made.id, { skipDeletedRecord: true }),
        action: { label: "Open", run: () => openTask(made.id) },
      });
    }).catch(() => { /* said by the save itself, with a way to try again */ });
  };

  /** What the dog would have brought, opened straight away. */
  const pickNext = () => {
    const [first] = findsFor({
      tasks: excludeExternalEvents(queryClient.getQueryData(["tasks"]) || []),
      priorities: queryClient.getQueryData(["priorities"]) || [],
      hiddenCalendars,
      todayStart,
      minutes: skyNow().real,
      skip: notToday(toDateStr(todayStart)),
    });
    if (first) openTask(first.task.id);
    else showDeleteToast({ label: "Nothing left to pick. You're all done." });
  };

  const sections = useMemo(() => {
    const actionsHere = ACTION_COMMANDS.filter((a) => (a.routes ? a.routes.includes(path) : a.shown()));
    // Pages turned off in Settings → Appearance aren't offered.
    const hidden = readHiddenViews();
    const goTo = NAV_COMMANDS.filter((c) => isGoToShown(c.path, hidden));
    const q = query.trim();

    if (!q) {
      const recentKeys = loadRecents();
      const byKey = new Map([...actionsHere, ...goTo].map((c) => [c.key, c]));
      const recents = recentKeys.map((k) => byKey.get(k)).filter(Boolean).slice(0, 4);
      const recentSet = new Set(recents.map((c) => c.key));
      return [
        recents.length && { title: "Recent", items: recents },
        { title: "Actions", items: actionsHere.filter((c) => !recentSet.has(c.key)) },
        { title: "Go to", items: goTo.filter((c) => !recentSet.has(c.key)) },
      ].filter(Boolean);
    }

    const records = allTasks || [];
    const tasks = excludeExternalEvents(records);
    const asTask = (task) => ({ key: `task:${task.id}`, label: task.title, icon: Circle, task });
    const stillOpen = tasks.filter((t) => !t.parent_id && t.status !== "done");
    // Titles first, then what is found in their words, tags and parts.
    const byTitle = fuzzyFilter(q, stillOpen, (t) => t.title || "", 8);
    const within = searchTasks(tasks, q).filter((t) => stillOpen.includes(t) && !byTitle.includes(t));
    const taskMatches = [...byTitle, ...within].slice(0, 8).map(asTask);
    const finished = tasks
      .filter((t) => !t.parent_id && t.status === "done")
      .sort((a, b) => String(b.completed_at || "").localeCompare(String(a.completed_at || "")));
    const finishedMatches = fuzzyFilter(q, finished, (t) => t.title || "", 5).map((task) => ({
      ...asTask(task),
      icon: CheckCircle2,
      note_end: task.completed_at ? `Done ${dayFinished(task.completed_at)}` : "Done",
    }));
    const events = records.filter(isExternalEvent);
    const eventMatches = fuzzyFilter(q, events, (t) => t.title || "", events.length)
      .sort(byComing(toDateStr(new Date())))
      .slice(0, 5)
      .map((event) => ({
        key: `event:${event.id}`,
        label: event.title,
        icon: CalendarRange,
        note_end: dayLabel(event.due_date),
        to: event.due_date ? `/Calendar?date=${event.due_date}&view=day` : "/Calendar",
      }));
    const tagMatches = tagsShown()
      ? fuzzyFilter(q.replace(/^#/, ""), tags, (t) => t.tag, 5).map(({ tag }) => ({ key: `tag:${tag}`, label: tag, icon: Hash, to: taskPagePath(tagsPath(), tag) }))
      : [];
    const noteMatches = fuzzyFilter(q, notesShown ? notes || [] : [], (n) => `${n.title || ""} ${n.content_text || ""}`, 5).map((n) => ({
      key: `note:${n.id}`,
      label: noteName(n),
      icon: NotebookPen,
      note: n,
      says: around(n, q),
    }));
    const settingsMatches = settingsFor(q);
    const commandMatches = fuzzyFilter(q, [...actionsHere, ...goTo], (c) => c.label, 6);
    // Whatever was typed can be kept. A task's day, #tags and the rest are
    // read out of it; words that leave no name open the form instead.
    const written = readNewTask(q, { priorities: priorities || [], known: tags.map((t) => t.tag) });
    const make = [
      {
        key: "make:task",
        label: `New task “${written?.title || q}”`,
        under: written?.understood.join(", "),
        icon: Plus,
        written,
        form: () => openNewTask(written
          // What was read goes in as fields; with nothing read, just the words.
          ? { title: written.title, ...(written.understood.length > 1 || written.title !== q ? written.fields : {}) }
          : { title: q }),
      },
      notesShown && { key: "make:note", label: `New note “${q}”`, icon: NotebookPen, run: () => newNote(navigate, path, q) },
    ].filter(Boolean);
    const goneTo = (kind, record) => () => {
      navigate("/RecentlyDeleted");
      lightRow(`${kind}:${record.id}`);
    };
    const asGone = (kind, label, record) => ({ key: `gone:${kind}:${record.id}`, label, icon: Trash2, run: goneTo(kind, record) });
    const gone = [
      ...fuzzyFilter(q, deletedTasks || [], (r) => r.title || "", 3).map((r) => asGone("task", r.title || "Untitled", r)),
      ...fuzzyFilter(q, notesShown ? deletedNotes || [] : [], (r) => `${r.title || ""} ${r.content_text || ""}`, 3).map((r) => asGone("note", noteName(r), r)),
    ];
    const day = isGoToShown("/Calendar", hidden) ? dayFor(q) : [];
    // "today" is the page before it is a day of the calendar.
    const dayFirst = q.toLowerCase() !== "today";
    const found = [
      { title: "Day", items: dayFirst ? day : [] },
      { title: "Tasks", items: taskMatches },
      { title: "Finished", items: finishedMatches },
      { title: "Events", items: eventMatches },
      { title: "Tags", items: tagMatches },
      { title: "Notes", items: noteMatches },
      { title: "Settings", items: settingsMatches },
      { title: "Do or go", items: commandMatches },
      { title: "Day", items: dayFirst ? [] : day },
      { title: "Make", items: make },
      // Last of all: it is not among what is kept.
      { title: "In Recently deleted", items: gone },
    ];
    // What these letters led to last time goes on top.
    const before = chosenBefore(q);
    const again = found.flatMap((section) => section.items).find((item) => item.key === before);
    return [
      { title: "Last time", items: again ? [again] : [] },
      ...found.map((section) => ({ ...section, items: section.items.filter((item) => item !== again) })),
    ].filter((section) => section.items.length);
  }, [query, path, open, notes, notesShown, allTasks, tags, priorities, deletedTasks, deletedNotes]);

  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const clampedIndex = Math.min(activeIndex, Math.max(flat.length - 1, 0));

  useEffect(() => {
    // Keep the highlighted row in view while arrowing through.
    const el = listRef.current?.querySelector('[data-active="true"]');
    el?.scrollIntoView({ block: "nearest" });
  }, [clampedIndex]);

  const execute = (command, { inForm = false } = {}) => {
    onOpenChange(false);
    if (!command) return;
    // Neither a new thing nor a deleted one should come first next time.
    if (!/^(make|gone):/.test(command.key)) rememberChosen(query, command.key);
    if (command.lit) {
      // The time is what lights it again when Settings is already showing it.
      navigate(command.to, { state: { litAt: Date.now() } });
      return;
    }
    if (command.task) {
      openTask(command.task.id);
      return;
    }
    if (command.note) {
      // The words go along, so the note is lit where they are found.
      navigate(`/Notes?note=${encodeURIComponent(command.note.id)}`, { state: { find: query.trim(), at: Date.now() } });
      return;
    }
    if (command.to) {
      navigate(command.to);
      return;
    }
    if (command.form) {
      // At once, unless the form was asked for or there is no name to give it.
      if (command.written && !inForm) addTask(command.written);
      else command.form();
      return;
    }
    if (/^(make|gone):/.test(command.key)) {
      command.run();
      return;
    }
    pushRecent(command.key);
    if (command.path) {
      // "Go to Tasks" opens Tasks the way the person set it to open.
      navigate(placePath(command.path));
      return;
    }
    // Defer action events one tick so the dialog's close (and its focus
    // restoration) never races the handler opening another dialog.
    setTimeout(() => command.run?.({ navigate, path, pickNext }), 50);
  };

  /** Mod+Enter on a task: done, with the row's own message and Undo. */
  const finish = (command) => {
    if (!command?.task || command.task.status === "done") return;
    rememberChosen(query, command.key);
    onOpenChange(false);
    actions.toggleDone(command.task);
  };

  const today = toDateStr(new Date());
  const priorityOf = (task) => (queryClient.getQueryData(["priorities"]) || []).find((p) => p.id === task.priority_id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // The whole window is the night sky, so there is no outside to press:
        // the empty sky closes it, as do Escape and Close. It takes presses
        // from the first moment (`!pointer-events-auto`): the page under a
        // dialog stops taking them just before the dialog itself starts to.
        className="dark data-[state=open]:!pointer-events-auto inset-0 block h-[100dvh] max-w-none translate-x-0 translate-y-0 overflow-hidden border-0 p-0 text-ink-100 shadow-none data-[state=closed]:!zoom-out-100 data-[state=open]:!zoom-in-100 data-[state=closed]:!slide-out-to-left-0 data-[state=closed]:!slide-out-to-top-0 data-[state=open]:!slide-in-from-left-0 data-[state=open]:!slide-in-from-top-0 sm:rounded-none"
        style={{ ...NIGHT, background: "linear-gradient(var(--sky-top), var(--sky-mid) 60%, var(--sky-low))" }}
        aria-describedby={undefined}
        data-testid="command-palette"
        onClick={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}
      >
        <DialogTitle className="sr-only">Search everything</DialogTitle>
        <Lighthouse />
        <div
          className="relative mx-auto flex h-full w-full max-w-3xl flex-col px-4 pb-[13vh] pt-4 sm:px-6 sm:pt-[9vh]"
          onClick={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}
        >
          <div className="flex items-center gap-3 border-b-2 border-ink-300/60 focus-within:border-ink-100">
            <Search aria-hidden="true" className="h-6 w-6 shrink-0 text-ink-200 max-sm:h-5 max-sm:w-5" />
            <input
              ref={inputRef}
              value={query}
              data-testid="command-palette-input"
              aria-label="Search everything"
              placeholder="Search everything"
              className="h-14 min-w-0 flex-1 bg-transparent text-[1.6rem] font-medium tracking-[-0.025em] text-ink-50 outline-none placeholder:font-normal placeholder:text-ink-400 sm:h-16 sm:text-[2.1rem]"
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIndex((i) => (flat.length ? (i + 1) % flat.length : 0));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIndex((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (e.metaKey || e.ctrlKey) finish(flat[clampedIndex]);
                  else execute(flat[clampedIndex], { inForm: e.shiftKey });
                } else if (e.key === "Escape" && !e.defaultPrevented) {
                  // In the first moments the dialog doesn't listen for it yet.
                  onOpenChange(false);
                }
              }}
            />
            {query ? (
              <ClearButton
                label="Clear"
                className="dark:text-ink-300"
                onClick={() => { setQuery(""); setActiveIndex(0); inputRef.current?.focus(); }}
              />
            ) : null}
            <DialogClose className="shrink-0 rounded-full px-3 py-1.5 text-[15px] font-medium text-ink-200 outline-none transition-colors hover:bg-white/10 hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-400">
              Close
            </DialogClose>
          </div>
          <div ref={listRef} className="-mx-3 min-h-0 overflow-y-auto pt-3 [scrollbar-width:thin] sm:-mx-4">
            {sections.map((section) => (
                <div key={section.title} className="pb-2">
                  <p className="px-3 pb-1 pt-2 text-[15px] font-medium text-ink-300 sm:px-4">{section.title}</p>
                  {section.items.map((command) => {
                    const index = flat.indexOf(command);
                    const on = index === clampedIndex;
                    const Icon = command.icon;
                    const due = command.task?.due_date;
                    const late = due && due < today;
                    return (
                      <button
                        key={command.key}
                        type="button"
                        data-active={on}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => execute(command, { inForm: e.shiftKey })}
                        onMouseEnter={() => setActiveIndex(index)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-full px-3 py-2 text-left text-[17px] sm:px-4",
                          on ? "bg-chosen text-chosen-foreground" : "text-ink-100",
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0 opacity-70" />
                        <span className="min-w-0">
                          <span className="block truncate">
                            <Found text={command.label} query={query.trim()} />
                            {command.says && <span className="opacity-75">, “<Found text={command.says} query={query.trim()} />”</span>}
                            {command.task && <Flag priority={priorityOf(command.task)} className="ml-1.5" />}
                          </span>
                          {/* What the words were understood to mean. */}
                          {command.under && <span className={cn("block truncate text-sm", !on && "text-ink-300")} data-testid="palette-understood">{command.under}</span>}
                        </span>
                        {command.note_end && <span className={cn("ml-auto shrink-0 text-sm", !on && "text-ink-300")}>{command.note_end}</span>}
                        {due && !command.note_end && <span className={cn("ml-auto shrink-0 text-sm", !on && (late ? "text-sun-300" : "text-ink-300"))}>{late ? lateLabel(due) : dayLabel(due)}</span>}
                      </button>
                    );
                  })}
                </div>
            ))}
          </div>
          {/* Where there is a keyboard to do it with. */}
          <p className="mt-auto hidden shrink-0 pt-3 text-center text-[13px] text-ink-300 [@media(hover:hover)_and_(pointer:fine)]:block" data-testid="palette-keys">
            {flat[clampedIndex]?.written
              ? `↑↓ to move, Enter to add it, ${isMacLike() ? "⇧" : "Shift"} Enter to open it first, Esc to close`
              : `↑↓ to move, Enter to open, ${isMacLike() ? "⌘" : "Ctrl"} Enter to mark a task done, Esc to close`}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
