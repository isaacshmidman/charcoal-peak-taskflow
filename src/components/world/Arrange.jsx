// @ts-nocheck
/**
 * @file Arranging the mountain: which tags are mountains on it, and (by
 * dragging anything on the land itself, or with the arrow keys on its name)
 * where everything goes. Every change is saved as it is made, and the land
 * moves to fit it.
 */
import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import Switch from "@/components/settings/SettingsToggle";
import { MOST_TAGS } from "@/lib/world/world";

/** More tags than this and there is a box to find one in. */
const MANY = 10;

export default function Arrange({ tags, on, arranged, onTag, onReset, onDone }) {
  const [find, setFind] = useState("");
  const [undo, setUndo] = useState(null);
  const full = on.length >= MOST_TAGS;
  const words = find.trim().toLowerCase();
  const listed = tags.filter((tag) => !words || tag.name.toLowerCase().includes(words)).sort((a, b) => Number(on.includes(b.name)) - Number(on.includes(a.name)) || a.name.localeCompare(b.name));
  return (
    <section data-hud aria-label="Arrange the mountain" className="world-panel">
      <h2 className="text-lg font-semibold">Arrange the mountain</h2>
      <p className="mt-0.5 text-sm text-ink-600 dark:text-ink-300">Drag any place or mountain to where you want it. With the keyboard, use the arrow keys on its name.</p>
      {tags.length > 0 && (
        <>
          <h3 className="mb-1 mt-4 text-sm font-semibold">Tags on the mountain <span className="font-normal text-ink-500 dark:text-ink-400">{on.length} of {MOST_TAGS}</span></h3>
          {tags.length > MANY && (
            <label className="mb-1 flex h-10 items-center gap-2 border-b border-border-hairline text-ink-500 dark:text-ink-400">
              <Search aria-hidden="true" className="h-4 w-4" />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a tag" aria-label="Find a tag" className="min-w-0 flex-1 bg-transparent text-base text-ink-900 outline-none dark:text-ink-50 sm:text-sm" />
            </label>
          )}
          <ul className="world-tags">
            {listed.map((tag) => {
              const shown = on.includes(tag.name);
              return (
                <li key={tag.name} className="flex min-h-[2.6rem] items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-[15px]">{tag.name}</span>
                  <span className="text-xs tabular-nums text-ink-500 dark:text-ink-400">{tag.open ? `${tag.open} to do` : ""}</span>
                  <Switch checked={shown} disabled={!shown && full} onChange={(next) => { setUndo(null); onTag(tag.name, next); }} label={`${tag.name} on the mountain`} />
                </li>
              );
            })}
          </ul>
          {full && <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">The mountain has room for {MOST_TAGS}. Take one off to put another on.</p>}
        </>
      )}
      <div className="mt-4 flex items-center justify-between gap-2">
        {undo ? <Button type="button" variant="ghost" className="h-10 px-3" onClick={() => { undo.back(); setUndo(null); }}>Undo</Button>
          : <Button type="button" variant="ghost" className="h-10 px-3" disabled={!arranged} onClick={() => setUndo({ back: onReset() })}>Put it all back</Button>}
        <Button type="button" className="h-10 px-5" onClick={onDone}>Done</Button>
      </div>
    </section>
  );
}
