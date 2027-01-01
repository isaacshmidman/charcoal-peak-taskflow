// @ts-nocheck
/**
 * @file Single row in the priorities list. Two visual modes:
 *   - read mode: dot, name, pencil, up/down reorder, delete x
 *   - edit mode (the pencil or a double-press to enter): name Input + save check + cancel x,
 *     with the colour dots under them (ColorDots.jsx)
 * A row on the priorities `.ds-list`: it brings no border of its own.
 */
import { useEffect, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Flag from "@/components/tasks/Flag";
import { ClearButton } from "@/components/ui/clear-button";
import ColorDots from "./ColorDots";
import { ReorderButtons } from "./parts";

export default function PriorityRow({ p, idx, total, isEditing, onStartEdit, onStopEdit, onDelete, onUpdate, onMoveUp, onMoveDown }) {
  const [editName, setEditName] = useState(p.name);
  const [editColor, setEditColor] = useState(p.color);

  // When this row becomes the active edit target, seed the draft fields from the current priority.
  // When another row steals the edit, this effect resets its draft back to the saved values so the
  // next time this row is opened we don't show stale input.
  useEffect(() => {
    if (isEditing) {
      setEditName(p.name);
      setEditColor(p.color);
    }
  }, [isEditing, p.name, p.color]);

  const save = () => {
    if (editName.trim()) onUpdate(p.id, { name: editName.trim(), color: editColor });
    onStopEdit();
  };

  if (isEditing) {
    return (
      <div
        className="space-y-1.5 py-1.5 pl-4 pr-2"
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onStopEdit(); } }}
      >
        <div className="flex min-h-[2rem] items-center gap-2">
          <Flag silent priority={{ color: editColor }} />
          <Input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }}
            aria-label="Priority name"
            className="h-8 min-w-0 flex-1"
            autoFocus />
          <Button aria-label="Save priority name" title="Save" size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-ink-700 hover:text-ink-900 dark:text-ink-200 dark:hover:text-ink-100" onClick={save}>
            <Check className="w-3.5 h-3.5" />
          </Button>
          <ClearButton label="Cancel renaming" onClick={onStopEdit} className="h-7 w-7" />
        </div>
        <ColorDots label="Priority colour" value={editColor} onChange={setEditColor} />
      </div>);

  }

  return (
    <div
      className="flex min-h-[2.75rem] items-center gap-3 py-1.5 pl-4 pr-2"
      onDoubleClick={onStartEdit}>

      <Flag silent priority={p} />
      <span className="text-sm font-medium text-ink-900 dark:text-ink-100 flex-1 min-w-0 break-words whitespace-normal">{p.name}</span>

      <Button aria-label={`Rename priority ${p.name}`} title="Rename" size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-ink-500 dark:text-ink-400" onClick={onStartEdit}>
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <ReorderButtons name={p.name} onUp={onMoveUp} onDown={onMoveDown} first={idx === 0} last={idx === total - 1} />
      <ClearButton label={`Delete priority ${p.name}`} onClick={() => onDelete(p.id)} className="h-7 w-7" />
    </div>);

}
