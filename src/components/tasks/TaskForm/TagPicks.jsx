// @ts-check
/**
 * @file On a phone's new task, the likely tags stand ready to be pressed, so
 * one can be put on without leaving the title. Their places never change:
 * a pressed one fills where it is.
 */
import { keepCaret } from "./keep-caret.js";
import { pickClass } from "./pick-class.js";

/** @param {{ names: string[], chosen: string[], onToggle: (name: string) => void }} props */
export default function TagPicks({ names, chosen, onToggle }) {
  if (!names.length) return null;
  return (
    <div role="group" aria-label="Likely tags" onMouseDown={keepCaret} className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
      {names.map((name) => (
        <button key={name} type="button" aria-pressed={chosen.includes(name)} className={pickClass} onClick={() => onToggle(name)}>
          <span dir="auto" className="truncate">#{name}</span>
        </button>
      ))}
    </div>
  );
}
