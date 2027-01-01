// @ts-nocheck
/**
 * @file The list of keyboard shortcuts, opened with `?` (Shift+/) or from
 * the You menu. It starts with what works on the page behind it, and has a
 * box to find a key by what it does. Pure presentation: the bindings live
 * in useGlobalShortcuts / lib/shortcuts.js; keep this list in step.
 */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { climbShown } from "@/lib/climb/shown";
import { usePref } from "@/lib/device-prefs";
import { goToShown } from "@/lib/go-to";
import { isMacLike } from "@/lib/shortcuts";
import { readHiddenViews, readNavOrder, shownPlaces } from "@/lib/navigation";

/** A key that types a character: these stop when single keys are off. */
const isSingle = (keys) => keys[0].length === 1 && !/[←→]/.test(keys[0]);

/** What works on the page behind the list, by its address. */
function onThisPage(pathname) {
  const search = [["/"], "Search this page"];
  const add = [["n"], pathname === "/Notes" ? "New note" : "New task"];
  const rows = [
    [["j"], "Down the list of tasks, and k up"],
    [["x"], "Tick the task you're on, and Shift X to choose it"],
  ];
  switch (pathname) {
    case "/Today": return [add, search, [["v"], "Overdue tasks"], ...rows];
    case "/Active": return [add, search, ...rows];
    case "/Groupings": return [add, search, [["d"], "Board by date"], [["t"], "Board by tag"]];
    case "/Completed": return [add, search];
    case "/Notes": return [add, search];
    case "/Calendar": return [
      add, search,
      [["d"], "Day"], [["w"], "Week"], [["m"], "Month"], [["y"], "Year"], [["t"], "Today"],
      [["←"], "Back one"], [["→"], "On one"], [["r"], "Sync calendars now"],
    ];
    case "/Mountain": return [add, [["i"], "Stand on the mountain, and back up"], [["←"], "Look along the mountain, and → (on the climb)"]];
    case "/Home": return [add];
    default: return [];
  }
}

function sectionsFor(pathname, open) {
  const mod = isMacLike() ? "⌘" : "Ctrl";
  const alt = isMacLike() ? "⌥" : "Alt";
  const hidden = open ? readHiddenViews() : [];
  const places = open ? shownPlaces(readNavOrder(), hidden).length : 5;
  const here = onThisPage(pathname);
  const onHere = (label) => here.some(([, each]) => each === label);
  return [
    { title: "On this page", rows: here },
    {
      title: "Anywhere",
      rows: [
        [["n"], "New task"],
        [[`${mod} K`], "Search everything"],
        [["z"], "Undo what you just did"],
        [["u"], "Unfold the map"],
        ...(climbShown() ? [[["f"], "What next? Ask the dog"]] : []),
        [["Esc"], "Close what's open"],
        [["?"], "Keyboard shortcuts"],
      ].filter(([, label]) => !onHere(label)),
    },
    {
      title: "Go to",
      rows: [
        [["1"], places > 1 ? `A place, in your own order (1 to ${places})` : "Your one place"],
        ...goToShown(hidden).map(([key, , name]) => [["g", key], name]),
      ],
    },
    {
      title: "A task's form",
      rows: [
        [["↵"], "Finish (in the title)"],
        [[`${mod} ↵`], "Save the task"],
      ],
    },
    {
      // Every binding here is live in the shared editor (richtext/
      // extensions.js), so it holds for descriptions and notes alike.
      title: "Writing, in descriptions and notes",
      rows: [
        [[`${mod} Z`], "Undo"],
        [[`${mod} ⇧ Z`], "Redo"],
        [[`${mod} B`], "Bold"],
        [[`${mod} I`], "Italic"],
        [[`${mod} U`], "Underline"],
        [[`${mod} ⇧ S`], "Strikethrough"],
        [[`${mod} ⇧ H`], "Highlight"],
        [[`${mod} E`], "Inline code"],
        [[`${mod} K`], "Add or edit a link"],
        [[`${mod} ${alt} 1`], "Heading (2 and 3 for smaller)"],
        [[`${mod} ⇧ B`], "Quote"],
        [[`${mod} ${alt} C`], "Code block"],
        [[`${mod} ⇧ 8`], "Bullet list"],
        [[`${mod} ⇧ 7`], "Numbered list"],
        [[`${mod} ⇧ 9`], "Checklist"],
        [["Tab"], "Indent (⇧ Tab to outdent)"],
        [["⇧ ↵"], "Line break in the same paragraph"],
      ],
      note: (
        <p className="pt-2 text-xs leading-5 text-ink-500 dark:text-ink-400">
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
    <kbd className="inline-flex items-center justify-center min-w-[1.4rem] h-6 px-1.5 rounded border border-ink-200 dark:border-night-line-strong bg-ink-50 dark:bg-night-raised text-[11px] font-semibold text-ink-700 dark:text-ink-200">
      {children}
    </kbd>
  );
}

function Row({ keys, label }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-xs text-ink-600 dark:text-ink-300">{label}</span>
      <span className="flex items-center gap-1 shrink-0">
        {keys.map((k, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-[10px] text-ink-400 dark:text-ink-500">then</span>}
            <Kbd>{k}</Kbd>
          </span>
        ))}
      </span>
    </div>
  );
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
      rows: section.rows.filter(([keys, label]) => (singleKeys || !isSingle(keys)) && label.toLowerCase().includes(wanted)),
      note: wanted ? null : section.note,
    }))
    .filter((section) => section.rows.length);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold text-ink-900 dark:text-ink-100">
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

        <div className="space-y-4">
          {sections.map((section) => (
            <div key={section.title}>
              <h3 className="text-xs font-medium text-ink-400 dark:text-ink-500 mb-1">{section.title}</h3>
              <div className="divide-y divide-ink-50 dark:divide-night-raised">
                {section.rows.map(([keys, label]) => <Row key={`${keys.join("")}${label}`} keys={keys} label={label} />)}
                {section.note}
              </div>
            </div>
          ))}
          {sections.length === 0 && <p className="text-xs text-ink-500 dark:text-ink-400">No shortcut does that</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
