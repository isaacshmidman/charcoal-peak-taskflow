// @ts-nocheck
/**
 * @file The climber and the dog, made your own: what they wear, their
 * coat and the dog's name, with the two of them walking past above as
 * they will be on every page. Kept on this device (lib/climb/look.js).
 */
import { useEffect, useState } from "react";
import Company from "@/components/company/Company";
import { Hills, Journey, Stars } from "@/components/sky/Scene";
import { COATS, HATS, JACKETS, NAME_LENGTH, PACKS, setLook, SKINS, useLook, USUAL } from "@/lib/climb/look";
import { footOf } from "@/lib/sky";
import { cn } from "@/lib/utils";
import { SettingRow, SettingsSection } from "./parts";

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
              onClick={() => setLook({ [part]: choice.id })}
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
  // Changed from outside this box (put back, or another tab): show that. What
  // is being typed is kept, spaces and all, while it means the same name.
  useEffect(() => {
    setName((typed) => (typed.replace(/\s+/g, " ").trim() === look.name ? typed : look.name));
  }, [look.name]);
  const changed = Object.keys(USUAL).some((part) => look[part] !== USUAL[part]);
  return (
    <SettingsSection id="set-look" label="The climber and the dog" footnote="Press the dog, or f, and it fetches you something to do.">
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
            onBlur={() => setName(look.name)}
            className="h-9 w-40 border-b-[1.5px] border-ink-900/50 bg-transparent px-1 text-right text-base outline-none placeholder:text-ink-500 focus:border-ink-900 dark:border-white/45 dark:placeholder:text-ink-300/70 dark:focus:border-sun-400 sm:text-sm"
          />
        </SettingRow>
        {changed && (
          <SettingRow label="Back to how they came">
            <button
              type="button"
              className="rounded px-1 text-sm font-medium underline decoration-1 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => { setLook(USUAL); setName(""); }}
            >
              Change back
            </button>
          </SettingRow>
        )}
      </div>
    </SettingsSection>
  );
}
