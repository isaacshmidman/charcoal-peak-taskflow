// @ts-check
/**
 * @file The four themes, each a small view of the hills under it: with
 * the day, the device's, always light, always dark. On Settings itself on
 * a wide screen, and on its Appearance page on any.
 */
import { useId } from "react";
import { useTheme } from "@/lib/ThemeProvider";
import { hillPath, ridge, treesOn } from "@/lib/sky";
import { rememberUndo } from "@/lib/undo-history";
import { cn } from "@/lib/utils";

/** @type {Array<{ value: import("@/lib/ThemeProvider").Appearance, label: string, says: string }>} */
const THEMES = [
  { value: "sun", label: "With the day", says: "Dark after sunset" },
  { value: "system", label: "System", says: "Matches device" },
  { value: "light", label: "Light", says: "Always light" },
  { value: "dark", label: "Dark", says: "Always dark" },
];

const W = 160;
const H = 104;
const FAR = hillPath(ridge({ width: W, y: 66, amp: 26, seed: 31, detail: 5 }), H);
const MID = hillPath(ridge({ width: W, y: 80, amp: 14, seed: 8, detail: 5 }), H);
const LAND = ridge({ width: W, y: 92, amp: 7, seed: 14, detail: 5 });
const NEAR = hillPath(LAND, H);
const TREES = treesOn(LAND, { count: 9, height: 22, seed: 5 });

/**
 * Each view's own colours. They stay put whichever theme the page around
 * them is in, which is the point of them.
 */
const LIGHTS = {
  day: { sky: ["#a6d2e0", "#d3e9df", "#fbeab6"], hills: ["#b9d7d6", "#5e9a9f", "#10414b"], orb: "#ffbf2e", at: [112, 34, 11] },
  dusk: { sky: ["#b9a9c9", "#e8b9ac", "#ffd9a8"], hills: ["#c98f8c", "#7b4f69", "#33264a"], orb: "#ff8f4a", at: [48, 44, 12] },
  night: { sky: ["#05131a", "#0d2a38", "#173f50"], hills: ["#1f4a5b", "#12323f", "#061a22"], orb: "#f2ead2", at: [112, 30, 10] },
};

/** @param {{ light: keyof typeof LIGHTS, id: string, clip?: string }} props */
function View({ light, id, clip }) {
  const { sky, hills, orb, at: [x, y, r] } = LIGHTS[light];
  return (
    <g clipPath={clip && `url(#${clip})`}>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        {sky.map((colour, i) => <stop key={colour} offset={i * 0.36} stopColor={colour} />)}
      </linearGradient>
      <path d={`M0 0H${W}V${H}H0z`} fill={`url(#${id})`} />
      {light === "night" && [[22, 16], [48, 30], [70, 12], [86, 34], [134, 14], [148, 44], [34, 46]].map(([sx, sy]) => <circle key={sx} cx={sx} cy={sy} r=".9" fill="#fff" opacity=".7" />)}
      <circle cx={x} cy={y} r={r * 2} fill={orb} opacity=".18" />
      <circle cx={x} cy={y} r={r} fill={orb} />
      <path d={FAR} fill={hills[0]} />
      <path d={MID} fill={hills[1]} />
      <path d={TREES} fill={hills[2]} />
      <path d={NEAR} fill={hills[2]} />
    </g>
  );
}

/** @param {{ theme: string }} props */
function ThemeView({ theme }) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="block h-full w-full">
      {theme === "system" ? (
        <>
          <clipPath id={`${id}night`}><path d={`M96 0H${W}V${H}H64z`} /></clipPath>
          <View light="day" id={`${id}a`} />
          <View light="night" id={`${id}b`} clip={`${id}night`} />
        </>
      ) : (
        <View light={theme === "dark" ? "night" : theme === "sun" ? "dusk" : "day"} id={`${id}a`} />
      )}
    </svg>
  );
}

export default function ThemeCards() {
  const { appearance, setAppearance } = useTheme();
  /** @param {import("@/lib/ThemeProvider").Appearance} next */
  const choose = (next) => {
    if (next === appearance) return;
    const before = appearance;
    setAppearance(next);
    rememberUndo("Theme", () => setAppearance(before), { redo: () => setAppearance(next), undone: "Theme put back" });
  };
  return (
    <div role="group" aria-label="Theme" className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
      {THEMES.map((theme) => {
        const chosen = appearance === theme.value;
        return (
          <button
            key={theme.value}
            type="button"
            aria-pressed={chosen}
            aria-label={`${theme.label} theme`}
            data-testid={`theme-${theme.value}`}
            onClick={() => choose(theme.value)}
            className="group min-w-0 text-left outline-none"
          >
            <span
              className={cn(
                "block aspect-[3/2] overflow-hidden rounded-[1.1rem] ring-offset-2 ring-offset-[var(--surface-page)] transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-ink-400",
                chosen ? "ring-[3px] ring-sun-400 group-focus-visible:ring-[3px] group-focus-visible:ring-sun-500" : "group-hover:ring-2 group-hover:ring-ink-300 dark:group-hover:ring-ink-600",
              )}
            >
              <ThemeView theme={theme.value} />
            </span>
            <span className="mt-2 block truncate px-0.5 text-[15px] font-medium leading-5 text-ink-900 dark:text-ink-100">{theme.label}</span>
            <span className="block truncate px-0.5 text-[13px] text-ink-500 dark:text-ink-400">{theme.says}</span>
          </button>
        );
      })}
    </div>
  );
}
