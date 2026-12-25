// @ts-nocheck
/**
 * @file Keyboard-shortcuts cheat-sheet, opened with `?` (Shift+/).
 * Pure presentation — the bindings live in useGlobalShortcuts /
 * lib/shortcuts.js; keep this list in sync when adding bindings.
 */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { climbShown } from "@/lib/climb/shown";
import { BOARD_PATH, TODAY_PATH } from "@/lib/world/parts";
import { isMacLike } from "@/lib/shortcuts";
import { isGoToShown, readHiddenViews, readNavOrder, shownPlaces } from "@/lib/navigation";

/** The g-keys, each shown only while its page is on (Settings → Appearance). */
const GO_TO = [
  ["o", "/Mountain", "Go to the mountain"],
  ["h", "/Home", "Go to Home"],
  ["t", "/Today", "Go to Today"],
  ["a", "/Active", "Go to Tasks"],
  ["g", "/Groupings", "Go to the board"],
  ["c", "/Calendar", "Go to Calendar"],
  ["d", "/Completed", "Go to completed tasks"],
  ["n", "/Notes", "Go to Notes"],
  ["m", TODAY_PATH, "Stand on today's way up"],
  ["e", BOARD_PATH, "Go to your expeditions"],
  ["s", "/Settings", "Go to Settings"],
];

function Kbd({ children }) {
  return (
    <kbd className="inline-flex items-center justify-center min-w-[1.4rem] h-6 px-1.5 rounded border border-ink-200 dark:border-night-line-strong bg-ink-50 dark:bg-night-raised text-[11px] font-semibold text-ink-700 dark:text-ink-200 shadow-sm">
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

function Section({ title, children }) {
  return (
    <div>
      <h3 className="text-xs font-medium text-ink-400 dark:text-ink-500 mb-1">
        {title}
      </h3>
      <div className="divide-y divide-ink-50 dark:divide-night-raised">{children}</div>
    </div>
  );
}

export default function ShortcutsHelp({ open, onOpenChange }) {
  const mod = isMacLike() ? "⌘" : "Ctrl";
  const alt = isMacLike() ? "⌥" : "Alt";
  const hidden = open ? readHiddenViews() : [];
  const places = open ? shownPlaces(readNavOrder(), hidden).length : 5;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold text-ink-900 dark:text-ink-100">
            Keyboard shortcuts
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <Section title="Navigation">
            <Row keys={["1"]} label={places > 1 ? `Jump to a place (in your own order, 1–${places})` : "Jump to your one place"} />
            {GO_TO.filter(([, path]) => isGoToShown(path, hidden)).map(([key, , label]) => (
              <Row key={key} keys={["g", key]} label={label} />
            ))}
          </Section>

          <Section title="Actions">
            <Row keys={["n"]} label="New task (new note on the Notes page)" />
            <Row keys={[mod, "K"]} label="Command palette — actions, navigation, task search" />
            <Row keys={["u"]} label="Unfold the map" />
            <Row keys={["i"]} label="Stand on the mountain, and back up (on the mountain)" />
            {climbShown() && <Row keys={["f"]} label="Fetch: the dog brings something to do next" />}
            <Row keys={["v"]} label="Move overdue tasks to today (on Today)" />
            <Row keys={["/"]} label="Search the current page" />
            <Row keys={["z"]} label="Undo a just-deleted task (while the toast shows)" />
            <Row keys={["←"]} label="Look along the mountain, and → (on the climb)" />
            <Row keys={["Esc"]} label="Close dialog / search" />
            <Row keys={["?"]} label="Show this cheat-sheet" />
          </Section>

          <Section title="Task form">
            <Row keys={["↵"]} label="Finish (in the title)" />
            <Row keys={[`${mod} ↵`]} label="Save the task" />
          </Section>

          {/* Every binding here is live in the shared editor (richtext/
              extensions.js), so it holds for descriptions and notes alike. */}
          <Section title="Writing — descriptions and notes">
            <Row keys={[`${mod} Z`]} label="Undo" />
            <Row keys={[`${mod} ⇧ Z`]} label="Redo" />
            <Row keys={[`${mod} B`]} label="Bold" />
            <Row keys={[`${mod} I`]} label="Italic" />
            <Row keys={[`${mod} U`]} label="Underline" />
            <Row keys={[`${mod} ⇧ S`]} label="Strikethrough" />
            <Row keys={[`${mod} ⇧ H`]} label="Highlight" />
            <Row keys={[`${mod} E`]} label="Inline code" />
            <Row keys={[`${mod} K`]} label="Add or edit a link" />
            <Row keys={[`${mod} ${alt} 1`]} label="Heading (2 and 3 for smaller)" />
            <Row keys={[`${mod} ⇧ B`]} label="Quote" />
            <Row keys={[`${mod} ${alt} C`]} label="Code block" />
            <Row keys={[`${mod} ⇧ 8`]} label="Bullet list" />
            <Row keys={[`${mod} ⇧ 7`]} label="Numbered list" />
            <Row keys={[`${mod} ⇧ 9`]} label="Checklist" />
            <Row keys={["Tab"]} label="Indent (⇧ Tab to outdent)" />
            <Row keys={["⇧ ↵"]} label="Line break in the same paragraph" />
            <p className="pt-2 text-xs leading-5 text-ink-500 dark:text-ink-400">
              Markdown works as you type or paste:{" "}
              <code className="font-mono">#</code> heading, <code className="font-mono">-</code> bullets,{" "}
              <code className="font-mono">1.</code> numbers, <code className="font-mono">&gt;</code> quote,{" "}
              <code className="font-mono">```</code> code, <code className="font-mono">**bold**</code>,{" "}
              <code className="font-mono">*italic*</code>, <code className="font-mono">==highlight==</code>.
            </p>
          </Section>

          <Section title="Tasks: board">
            <Row keys={["d"]} label="Board by date" />
            <Row keys={["t"]} label="Board by tag" />
          </Section>

          <Section title="Calendar">
            <Row keys={["d"]} label="Day view" />
            <Row keys={["w"]} label="Week view" />
            <Row keys={["m"]} label="Month view" />
            <Row keys={["y"]} label="Year view" />
            <Row keys={["t"]} label="Jump to today" />
            <Row keys={["←"]} label="Previous period" />
            <Row keys={["→"]} label="Next period" />
            <Row keys={["r"]} label="Sync calendars now" />
          </Section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
