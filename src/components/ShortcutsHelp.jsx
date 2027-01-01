// @ts-nocheck
/**
 * @file The list of keyboard shortcuts, opened with `?` (Shift+/) or from
 * the You menu. It starts with what works on the page behind it, and has a
 * box to find a key by what it does. Two columns on a computer, so the whole
 * list is in view. A line can be pressed: the box closes and the key is
 * pressed for you, so it does exactly what the key does. The bindings live
 * in useGlobalShortcuts / lib/shortcuts.js; keep this list in step.
 */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { climbShown } from "@/lib/climb/shown";
import { usePref } from "@/lib/device-prefs";
import { goToShown } from "@/lib/go-to";
import { isMacLike } from "@/lib/shortcuts";
import { readHiddenViews, readNavOrder, shownPlaces } from "@/lib/navigation";

/** A key that types a character: these stop when single keys are off. */
const isSingle = (keys) => /^((⇧|Shift) )?[^←→↑↓↵]$/.test(keys[0]);

/** Several keys that each do their part, rather than one after another. */
const EACH = "";
/** How long the box is given to close before the key is pressed. */
const CLOSING_MS = 30;
const CLOSING_TRIES = 30;

/** How the keys are written: a Mac's signs, and everywhere else their names. */
function keyNames() {
  const mac = isMacLike();
  return { mod: mac ? "⌘" : "Ctrl", alt: mac ? "⌥" : "Alt", shift: mac ? "⇧" : "Shift", enter: mac ? "↵" : "Enter" };
}

/** What pressing a line presses: one key, or several after each other. */
const key = (name, more) => [{ key: name, ...more }];
const withMod = (name, more) => key(name, { [isMacLike() ? "metaKey" : "ctrlKey"]: true, ...more });

/** What the page behind has on it that keys work on. */
function onScreen() {
  const has = (selector) => !!document.querySelector(selector);
  return {
    rows: has("#page [data-row-id]"),
    // A key that acts on "the marked one" has nothing to act on without it.
    marked: has("#page [data-marked]"),
    choosing: has("#page [data-row-title][aria-pressed]"),
    hours: has('#page [data-testid^="calendar-timed-"]'),
  };
}

/** Going down a list of tasks (lib/row-keys.js). */
function rowLines({ rows, marked, choosing }) {
  if (!rows) return [];
  const { mod, shift } = keyNames();
  const onMarked = (press) => (marked ? press : undefined);
  return [
    [["j", "k"], "Down the list, and up", EACH, key("j")],
    [["↑", "↓"], "The same, once a row is marked", EACH, onMarked(key("ArrowDown"))],
    [["Home", "End"], "First and last, once a row is marked", EACH],
    [["x"], "Tick the marked task", undefined, onMarked(key("x"))],
    [[`${shift} X`], "Choose it", undefined, onMarked(key("X", { shiftKey: true }))],
    [["."], "Open its menu", undefined, onMarked(key("."))],
    [["d"], "Change its date", undefined, onMarked(key("d"))],
    [["Delete"], "Delete it", undefined, onMarked(key("Delete"))],
    [[`${mod} A`], "Choose all, while choosing", undefined, choosing ? withMod("a") : undefined],
  ];
}

/** What works on the page behind the list, by its address. */
function onThisPage(pathname, screen) {
  const { alt } = keyNames();
  const search = [["/"], "Search this page", undefined, key("/")];
  const add = [["n"], pathname === "/Notes" ? "New note" : "New task", undefined, key("n")];
  const rows = rowLines(screen);
  switch (pathname) {
    case "/Today": return [add, search, [["v"], "Overdue tasks", undefined, key("v")], ...rows];
    case "/Active": case "/Completed": return [add, search, ...rows];
    // On the board d is the marked task's date; with none marked, the columns.
    case "/Groupings": return [
      add, search, ...rows,
      [["d"], "Board by date, with no task marked", undefined, screen.marked ? undefined : key("d")],
      [["t"], "Board by tag", undefined, key("t")],
    ];
    // The notes go by the rows' keys, less the two that are a task's own.
    case "/Notes": return [add, search, ...rows.filter(([keys]) => keys[0] !== "x" && keys[0] !== "d")];
    case "/RecentlyDeleted": return [search];
    case "/Calendar": return [
      add, search,
      [["d"], "Day", undefined, key("d")],
      [["w"], "Week", undefined, key("w")],
      [["m"], "Month", undefined, key("m")],
      [["y"], "Year", undefined, key("y")],
      [["t"], "Today", undefined, key("t")],
      [["←", "→"], "Back one, and on one", EACH, key("ArrowRight")],
      // Only the week and the day have hours to grow.
      ...(screen.hours ? [
        [["+", "-"], "Taller hours, and shorter", EACH, key("+")],
        [[`${alt} ←→↑↓`], "Move the task you're on"],
      ] : []),
      [["r"], "Sync calendars now", undefined, key("r")],
    ];
    case "/Mountain": return [add, [["i"], "Stand on the mountain, and back up", undefined, key("i")], [["←", "→"], "Look along the mountain (on the climb)", EACH]];
    case "/Home": return [add];
    default: return [];
  }
}

function sectionsFor(pathname, open) {
  const { mod, alt, shift, enter } = keyNames();
  const hidden = open ? readHiddenViews() : [];
  const order = open ? shownPlaces(readNavOrder(), hidden) : [];
  const places = open ? order.length : 5;
  const here = open ? onThisPage(pathname, onScreen()) : [];
  const onHere = (label) => here.some(([, each]) => each === label);
  return [
    { title: "On this page", column: 0, rows: here },
    {
      title: "Anywhere",
      column: 0,
      rows: [
        [["n"], "New task", undefined, key("n")],
        [[`${mod} K`], "Search everything", undefined, withMod("k")],
        [[`${mod} ${enter}`], "Mark the task done, in search"],
        [["z"], "Undo what you just did", undefined, key("z")],
        [[`${mod} ${shift} Z`], "Do it again after Undo", undefined, withMod("Z", { shiftKey: true })],
        [["u"], "Unfold the map", undefined, key("u")],
        ...(climbShown() ? [[["f"], "What next? Ask the dog", undefined, key("f")]] : []),
        // Pressed, it closes this box, which is what is open.
        [["Esc"], "Close what's open", undefined, []],
        [["?"], "Keyboard shortcuts"],
        // Not what the page has already listed, nor "n" again where it makes a note.
      ].filter(([keys, label]) => !onHere(label) && !(keys[0] === "n" && here.some(([each]) => each[0] === "n"))),
    },
    {
      title: "A task's form",
      column: 0,
      rows: [
        [[enter], "Finish (in the title)"],
        [[`${mod} ${enter}`], "Save the task"],
      ],
    },
    {
      title: "Go to",
      column: 1,
      // Short names, so they go two abreast.
      pairs: true,
      rows: [
        [["1"], places > 1 ? `A place (1 to ${places})` : "Your one place", undefined, key("1")],
        ...goToShown(hidden).map(([letter, , name]) => [["g", letter], name, undefined, [{ key: "g" }, { key: letter }]]),
      ],
    },
    {
      // Every binding here is live in the shared editor (richtext/
      // extensions.js), so it holds for descriptions and notes alike.
      // They are typed while writing, so single keys being off doesn't stop them.
      title: "Writing, in descriptions and notes",
      column: 1,
      typed: true,
      rows: [
        [[`${mod} Z`, `${mod} ${shift} Z`], "Undo, and redo", EACH],
        [[`${mod} B`, "I", "U"], "Bold, italic, underline", EACH],
        [[`${mod} ${shift} S`, "H"], "Strikethrough, highlight", EACH],
        [[`${mod} E`, `${mod} ${alt} C`], "Code, in a line or a block", EACH],
        [[`${mod} K`], "Add or edit a link"],
        [[`${mod} ${alt} 1`], "Heading (2 and 3 for smaller)"],
        [[`${mod} ${shift} B`], "Quote"],
        [[`${mod} ${shift} 8`, "7", "9"], "Bullets, numbers, checklist", EACH],
        [["Tab", `${shift} Tab`], "Indent, outdent", EACH],
        [[`${shift} ${enter}`], "New line, same paragraph"],
        [["/"], "Add a block, in a note"],
        [["[["], "Link to another note"],
      ],
      note: (
        <p className="pt-1.5 text-xs leading-5 text-ink-500 dark:text-ink-400">
          Markdown works as you type or paste:{" "}
          <code className="font-mono">#</code> heading, <code className="font-mono">-</code> bullets,{" "}
          <code className="font-mono">1.</code> numbers, <code className="font-mono">&gt;</code> quote,{" "}
          <code className="font-mono">```</code> code, <code className="font-mono">**bold**</code>,{" "}
          <code className="font-mono">*italic*</code>, <code className="font-mono">==highlight==</code>.
        </p>
      ),
    },
  ];
}

function Kbd({ children }) {
  return (
    <kbd className="inline-flex h-5 min-w-[1.25rem] items-center justify-center whitespace-nowrap rounded border border-ink-200 bg-ink-50 px-1.5 text-[11px] font-semibold text-ink-700 dark:border-night-line-strong dark:bg-night-raised dark:text-ink-200">
      {children}
    </kbd>
  );
}

const line = "flex min-h-6 w-full items-center justify-between gap-3 py-px";

/** A line of the box. With `onPress` it is a button that does what it says. */
function Row({ keys, label, join = "then", onPress }) {
  const inside = (
    <>
      <span className="min-w-0 text-xs text-ink-600 dark:text-ink-300">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {keys.map((k, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && join && <span className="text-[10px] text-ink-400 dark:text-ink-500">{join}</span>}
            <Kbd>{k}</Kbd>
          </span>
        ))}
      </span>
    </>
  );
  if (!onPress) return <div className={line}>{inside}</div>;
  return (
    <button type="button" onClick={onPress} className={`${line} -mx-1.5 box-content rounded-md px-1.5 text-left outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/50`}>
      {inside}
    </button>
  );
}

/**
 * Press keys on the page once the box has gone and focus is back where it
 * was, as if the person had: every key has one place that answers it.
 * @param {KeyboardEventInit[]} keys
 */
function pressOnPage(keys, tries = CLOSING_TRIES) {
  setTimeout(() => {
    if (tries && document.querySelector('[data-testid="shortcuts-help"]')) {
      pressOnPage(keys, tries - 1);
      return;
    }
    // A moment more: focus is handed back just after the box goes.
    setTimeout(() => keys.forEach((init) => {
      (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
    }), CLOSING_MS);
  }, CLOSING_MS);
}

export default function ShortcutsHelp({ open, onOpenChange }) {
  const { pathname } = useLocation();
  const singleKeys = usePref("singleKeys") === "on";
  const [words, setWords] = useState("");
  useEffect(() => { if (!open) setWords(""); }, [open]);
  const wanted = words.trim().toLowerCase();
  const sections = sectionsFor(pathname, open)
    .map((section) => ({
      ...section,
      rows: section.rows.filter(([keys, label]) => (singleKeys || section.typed || !isSingle(keys))
        && `${label} ${keys.join(" ")}`.toLowerCase().includes(wanted)),
      note: wanted ? null : section.note,
    }))
    .filter((section) => section.rows.length);
  const columns = [0, 1].map((column) => sections.filter((section) => section.column === column)).filter((list) => list.length);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] gap-3 overflow-y-auto sm:max-w-3xl sm:p-5" aria-describedby={undefined} data-testid="shortcuts-help">
        <DialogHeader>
          <DialogTitle className="pr-10 text-sm font-semibold text-ink-900 dark:text-ink-100">
            Keyboard shortcuts
          </DialogTitle>
        </DialogHeader>

        <input
          type="search"
          value={words}
          onChange={(e) => setWords(e.target.value)}
          aria-label="Find a shortcut"
          placeholder="Find a shortcut"
          className="h-9 w-full rounded-lg border border-border-hairline bg-transparent px-3 text-base text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-100 md:text-sm"
        />

        {!singleKeys && (
          <p className="text-xs leading-5 text-ink-500 dark:text-ink-400">Single keys are off. You can turn them on in Settings, under Appearance.</p>
        )}

        <div className={columns.length > 1 ? "grid items-start gap-x-8 gap-y-3 sm:grid-cols-2" : ""}>
          {columns.map((list) => (
            <div key={list[0].column} className="min-w-0 space-y-3">
              {list.map((section) => (
                <div key={section.title}>
                  <h3 className="mb-0.5 text-xs font-medium text-ink-400 dark:text-ink-500">{section.title}</h3>
                  <div className={section.pairs ? "grid grid-cols-2 gap-x-4" : ""}>
                    {section.rows.map(([keys, label, join, press]) => (
                      <Row
                        key={`${keys.join("")}${label}`}
                        keys={keys}
                        label={label}
                        join={join}
                        onPress={press && (() => { onOpenChange(false); pressOnPage(press); })}
                      />
                    ))}
                  </div>
                  {section.note}
                </div>
              ))}
            </div>
          ))}
          {sections.length === 0 && <p className="text-xs text-ink-500 dark:text-ink-400">No shortcut does that</p>}
        </div>

        {/* Last, so the caret starts in the search box. */}
        <DialogClose
          aria-label="Close"
          className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-500 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-400 dark:hover:text-ink-100"
        >
          <X className="h-4 w-4" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
