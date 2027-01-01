// @ts-nocheck
/**
 * @file The climber and the dog, made your own: what they wear, their
 * coat and the dog's name, with the two of them walking past above as
 * they will be on every page. Kept on this device (lib/climb/look.js).
 * Folded to one row until asked for, as it is long.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import Company from "@/components/company/Company";
import { Hills, Journey, Stars } from "@/components/sky/Scene";
import { COATS, HATS, JACKETS, NAME_LENGTH, PACKS, setLook, SKINS, useLook, USUAL } from "@/lib/climb/look";
import { footOf } from "@/lib/sky";
import { rememberUndo } from "@/lib/undo-history";
import { cn } from "@/lib/utils";
import { changeAppearance } from "./appearanceReset";
import { SettingRow, settingsHint } from "./parts";

/** @type {import("@/components/sky/Scene").Hill[]} */
const HILLS = [
  { on: 0, y: 74, amp: 60, seed: 31 },
  { on: 1, y: 100, amp: 40, seed: 8 },
  { on: 4, y: 138, amp: 10, seed: 14, trees: 9, treeHeight: 30 },
];
const FRONT = footOf({ ...HILLS[2], width: 640, height: 170, from: 100 });

/** One thing to choose: a row of colours. */
function Swatches({ label, part, choices, value }) {
  return (
    <SettingRow label={label}>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap justify-end gap-1.5">
        {choices.map((choice) => {
          const on = choice.id === value;
          return (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={choice.name}
              title={choice.name}
              onClick={() => changeAppearance(label, () => setLook({ [part]: choice.id }))}
              className={cn(
                "h-8 w-8 rounded-full border border-ink-900/15 outline-none ring-offset-2 ring-offset-[var(--surface-page)] transition-shadow focus-visible:ring-2 focus-visible:ring-ink-500 dark:border-white/20",
                on && "ring-[3px] ring-sun-400 focus-visible:ring-sun-500",
              )}
              style={{ background: choice.light }}
            />
          );
        })}
      </div>
    </SettingRow>
  );
}

export default function LookSection() {
  const look = useLook();
  const [name, setName] = useState(look.name);
  // Open when the search came for it.
  const asked = useSearchParams()[0].get("part") === "set-look";
  const [open, setOpen] = useState(asked);
  useEffect(() => { if (asked) setOpen(true); }, [asked]);
  /** The name as typing began: one way back for the whole of it. */
  const nameWas = useRef(look.name);
  const keepNameBack = () => {
    const [was, now] = [nameWas.current, look.name];
    if (was === now) return;
    nameWas.current = now;
    rememberUndo("The dog's name", () => setLook({ name: was }), { redo: () => setLook({ name: now }), undone: "The dog's name put back" });
  };
  // Changed from outside this box (put back, or another tab): show that. What
  // is being typed is kept, spaces and all, while it means the same name.
  useEffect(() => {
    setName((typed) => (typed.replace(/\s+/g, " ").trim() === look.name ? typed : look.name));
  }, [look.name]);
  const changed = Object.keys(USUAL).some((part) => look[part] !== USUAL[part]);
  return (
    <div id="set-look" className="-mt-px">
      <div className="ds-list">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
          className="flex min-h-[3.25rem] w-full items-center justify-between gap-4 bg-surface-card px-4 py-2.5 text-left text-sm font-medium text-ink-900 dark:text-ink-100"
        >
          The climber and the dog
          <ChevronDown aria-hidden="true" className={cn("h-4 w-4 shrink-0 text-ink-500 dark:text-ink-400", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div className="mt-2">
      <div aria-hidden="true" data-testid="look-preview" className="relative mb-1 h-[170px] overflow-hidden rounded-[1.4rem]" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 55%, var(--sky-low))" }}>
        <Stars />
        <Journey size={34} top={22} bottom={60} from={12} to={34} />
        <Hills hills={HILLS} height={170} width={640} />
        <Company doing="show" on={4} {...FRONT} spot={0.56} size={1.5} pressable={false} />
      </div>
      <div className="ds-list">
        <Swatches label="Jacket" part="jacket" choices={JACKETS} value={look.jacket} />
        <Swatches label="Pack and scarf" part="pack" choices={PACKS} value={look.pack} />
        <Swatches label="Hat" part="hat" choices={HATS} value={look.hat} />
        <Swatches label="Skin" part="skin" choices={SKINS} value={look.skin} />
        <Swatches label="Dog" part="dog" choices={COATS} value={look.dog} />
        <SettingRow label="The dog's name" htmlFor="dog-name">
          <input
            id="dog-name"
            type="text"
            value={name}
            maxLength={NAME_LENGTH}
            placeholder="Give it one"
            autoComplete="off"
            onChange={(e) => { setName(e.target.value); setLook({ name: e.target.value }); }}
            onFocus={() => { nameWas.current = look.name; }}
            onBlur={() => { setName(look.name); keepNameBack(); }}
            className="h-9 w-40 border-b-[1.5px] border-ink-900/50 bg-transparent px-1 text-right text-base outline-none placeholder:text-ink-500 focus:border-ink-900 dark:border-white/45 dark:placeholder:text-ink-300/70 dark:focus:border-sun-400 sm:text-sm"
          />
        </SettingRow>
        {changed && (
          <SettingRow label="Back to how they came">
            <button
              type="button"
              className="rounded px-1 text-sm font-medium underline decoration-1 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => { changeAppearance("The climber and the dog", () => setLook(USUAL)); setName(""); }}
            >
              Change back
            </button>
          </SettingRow>
        )}
      </div>
          <p className={cn(settingsHint, "mt-2")}>Press the dog, or f, and it fetches you something to do.</p>
        </div>
      )}
    </div>
  );
}
