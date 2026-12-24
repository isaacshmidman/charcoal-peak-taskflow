// @ts-check
/**
 * @file What a page of paper shows when it has nothing on it: a view, with
 * a line or two in its sky. `summit` is the top of the mountain, for a list
 * that's done; `clouds` is open sky, for notes.
 */
import Company from "@/components/company/Company";
import { footOf } from "@/lib/sky";
import { DriftingCloud, Hills, Journey, Peak, Stars } from "./Scene";
import { cn } from "@/lib/utils";

/** @type {Record<"summit" | "clouds", import("./Scene").Hill[]>} */
const HILLS = {
  summit: [{ on: 4, y: 372, amp: 26, seed: 14, trees: 20, treeHeight: 46 }],
  clouds: [
    { on: 0, y: 296, amp: 90, seed: 31 },
    { on: 1, y: 336, amp: 60, seed: 8 },
    { on: 4, y: 376, amp: 24, seed: 13, trees: 18, treeHeight: 42 },
  ],
};

/** The hill in front, to sit on. */
const FRONT = {
  summit: footOf({ ...HILLS.summit[0], width: 700, height: 400, from: 330 }),
  clouds: footOf({ ...HILLS.clouds[2], width: 700, height: 400, from: 330 }),
};

/** @param {{ kind?: "summit" | "clouds", title: string, children?: import("react").ReactNode, className?: string }} props */
export default function EmptyScene({ kind = "summit", title, children, className }) {
  return (
    <div
      className={cn("on-sky relative h-[25rem] w-full overflow-hidden rounded-[1.75rem]", className)}
      style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 60%, var(--sky-low))" }}
    >
      <Stars />
      <Journey size={46} top={30} bottom={58} from={62} to={90} />
      {kind === "clouds" && (
        <>
          <DriftingCloud width={150} style={{ left: "10%", top: "42%" }} />
          <DriftingCloud width={96} style={{ left: "46%", top: "52%" }} />
        </>
      )}
      <Hills hills={kind === "summit" ? [{ on: 0, y: 270, amp: 90, seed: 31 }] : HILLS.clouds} height={400} width={700} />
      {kind === "summit" && (
        <>
          <svg viewBox="0 0 700 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
            <Peak x={350} base={400} width={300} height={226} snow />
            <path d="M350 178V142" stroke="var(--ink-900)" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M350 142l27 9-27 10z" fill="#e2521f" stroke="var(--ink-900)" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          <Hills hills={HILLS.summit} height={400} width={700} />
        </>
      )}
      {/* Nothing to do: they have lit a fire. */}
      <Company doing="camp" on={4} {...FRONT[kind]} spot={0.62} size={0.95} pressable={false} />
      <div className="relative max-w-[26rem] px-5 pt-5 sm:px-7 sm:pt-6">
        <p className="text-[1.6rem] font-semibold leading-tight tracking-[-0.025em] text-ink-900 dark:text-ink-50">{title}</p>
        {children && <p className="mt-1 text-[16px] text-ink-800 dark:text-ink-200">{children}</p>}
      </div>
    </div>
  );
}
