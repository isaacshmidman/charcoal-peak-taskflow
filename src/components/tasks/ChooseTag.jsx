// @ts-check
/**
 * @file The "Tag" pop-up of the choosing bar: pick a tag or type a new one.
 * The tags are the saved ones and the ones tasks wear, the most used first.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { sameTag } from "@/lib/task-form-words";
import { cn } from "@/lib/utils";

/** How many show at once; the rest are found by typing. */
const SHOWN = 8;

/** The list itself, made anew each time it opens. @param {{ onPick: (tag: string) => void }} props */
function Tags({ onPick }) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const { data: saved = [] } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });

  /** @type {Map<string, number>} */
  const usage = new Map(/** @type {{ name: string }[]} */ (saved).map((tag) => [tag.name, 0]));
  for (const task of /** @type {{ tags?: string[] }[]} */ (tasks)) for (const name of task.tags || []) usage.set(name, (usage.get(name) || 0) + 1);
  const known = [...usage.keys()].sort((a, b) => (usage.get(b) || 0) - (usage.get(a) || 0) || a.localeCompare(b));

  // A leading # is how it's typed in a title; it isn't part of the name.
  const typed = text.trim().replace(/^#+/, "").trim();
  const found = known.filter((name) => name.toLowerCase().includes(typed.toLowerCase()));
  const isNew = !!typed && !known.some((name) => name.toLowerCase() === typed.toLowerCase());
  const options = [...found.slice(0, SHOWN), ...(isNew ? [typed] : [])];
  const at = Math.min(active, options.length - 1);

  const onKeyDown = (/** @type {React.KeyboardEvent} */ e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      // A whole tag typed is that tag, whichever row is lit.
      const name = typed && !isNew && active === 0 ? sameTag(typed, known) : options[at];
      if (name) onPick(name);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && options.length) {
      e.preventDefault();
      setActive((at + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    }
  };

  return (
    <>
      <input
        value={text}
        onChange={(e) => { setText(e.target.value); setActive(0); }}
        onKeyDown={onKeyDown}
        aria-label="Tag to add"
        placeholder="Pick or type a tag"
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="done"
        maxLength={100}
        className="h-10 w-full rounded-lg border border-border-strong bg-surface-card px-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-ink-900 sm:h-9 sm:text-sm dark:bg-night-sunken dark:focus:border-sun-400"
      />
      {options.length > 0 && (
        <ul aria-label="Tags" className="mt-1 max-h-56 overflow-y-auto overscroll-contain">
          {options.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => onPick(name)}
                onPointerMove={() => setActive(i)}
                className={cn("block min-h-11 w-full truncate rounded-md px-2.5 py-1.5 text-left text-sm sm:min-h-8", i === at && "bg-selected")}
              >
                {isNew && name === typed ? <>Create “{name}”</> : name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {found.length > SHOWN && <p className="px-2.5 py-1 text-[11px] text-ink-500 dark:text-ink-400">{found.length - SHOWN} more, keep typing</p>}
    </>
  );
}

/** @param {{ onPick: (tag: string) => void, children: React.ReactNode }} props  `children`: the button that opens it */
export default function ChooseTag({ onPick, children }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="center" aria-label="Add a tag to the chosen" className="w-60 p-2">
        <Tags onPick={(tag) => { setOpen(false); onPick(tag); }} />
      </PopoverContent>
    </Popover>
  );
}
