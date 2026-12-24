// @ts-check
/**
 * @file The pages outside the app's frame (signing in, connecting an AI
 * app, a page that isn't there, the moment before the app is up): the
 * whole landscape, under the same sky and the same sun as the app.
 */
import { memo } from "react";
import { Link } from "react-router-dom";
import Logo from "@/components/Logo";
import Company from "@/components/company/Company";
import { footOf } from "@/lib/sky";
import { cn } from "@/lib/utils";
import { Birds, Hills, Journey, Ridge, Stars } from "./Scene";

/** @type {import("./Scene").Hill[]} */
const FAR = [
  { on: 0, y: 560, amp: 170, seed: 11 },
  { on: 1, y: 670, amp: 110, seed: 17 },
  { on: 2, y: 770, amp: 60, seed: 29, trees: 24, treeHeight: 40 },
  { on: 4, y: 840, amp: 34, seed: 6, trees: 30, treeHeight: 62 },
];
/** The nearest of them, to stand on. */
export const NEAREST = footOf({ ...FAR[3], width: 1440, height: 900, from: 700 });
/** The same hills in fog, for a page that isn't there. @type {import("./Scene").Hill[]} */
const FOG = [
  { on: 0, y: 520, amp: 150, seed: 41 },
  { on: 0, y: 640, amp: 90, seed: 23, trees: 18, treeHeight: 34 },
  { on: 1, y: 760, amp: 56, seed: 14, trees: 22, treeHeight: 62 },
];

const LOST = footOf({ ...FOG[2], width: 1440, height: 900, from: 640 });

/** The sky with the sun or moon in it, filling whatever holds it. @param {{ hills?: import("./Scene").Hill[] | null, size?: number, top?: number, bottom?: number, from?: number, to?: number, birds?: boolean }} props */
function SkyDrawing({ hills = FAR, size = 96, top = 22, bottom = 50, from, to, birds = true }) {
  return (
    <div aria-hidden="true" className="sky pointer-events-none absolute inset-0 overflow-hidden">
      <Stars />
      <Journey size={size} top={top} bottom={bottom} from={from} to={to} />
      {birds && <Birds style={{ left: "66%", top: "28%" }} />}
      {hills && <Hills hills={hills} height={900} />}
    </div>
  );
}
export const OpenSky = memo(SkyDrawing);

/** The name of the app, at the top left of every page outside its frame. @param {{ className?: string, link?: boolean }} props */
export function Wordmark({ className, link = false }) {
  const inside = (
    <>
      <Logo size={28} title="" />
      <span className="text-xl font-semibold tracking-tight">Zephyrly</span>
    </>
  );
  const look = cn("inline-flex items-center gap-2.5 text-ink-900 dark:text-ink-100", className);
  return link ? <Link to="/" className={look}>{inside}</Link> : <span className={look}>{inside}</span>;
}

/**
 * A page that is a picture above and dark ground below, where the words
 * and buttons are.
 * @param {{ children: import("react").ReactNode, picture: import("react").ReactNode, className?: string, testid?: string }} props
 */
export function Ground({ children, picture, className, testid }) {
  return (
    <main className="on-sky relative flex min-h-[100dvh] flex-col overflow-hidden" data-testid={testid}>
      <div className="relative min-h-[16rem] flex-[1_1_46vh]">{picture}</div>
      <div className="dark land land-5 relative flex-[1_1_auto] px-5 pb-10 pt-4 sm:pt-6">
        <Ridge on={5} seed={6} height={56} trees={26} treeHeight={30} />
        <div className={cn("relative mx-auto w-full max-w-lg", className)}>{children}</div>
      </div>
    </main>
  );
}

/** A page of fog, for an address with nothing at it. @param {{ children: import("react").ReactNode }} props */
export function Fog({ children }) {
  return (
    <main className="on-sky relative min-h-[100dvh] overflow-hidden">
      <OpenSky hills={null} size={72} top={12} bottom={34} from={70} to={90} birds={false} />
      <Hills hills={FOG} height={900} className="opacity-75" />
      <Company doing="mist" on={1} {...LOST} spot={0.5} size={1.1} pressable={false} />
      {[52, 66, 82].map((top, i) => (
        <div key={top} aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-[24vh]" style={{ top: `${top}%`, opacity: 0.62 - i * 0.1, background: "linear-gradient(transparent, var(--sky-low) 45%, transparent)" }} />
      ))}
      <div className="relative">{children}</div>
    </main>
  );
}

/**
 * The moment before the app is up: the sky the app is about to open on.
 * It waits a beat before it shows, so a quick start has no flash of it.
 */
export function Waking() {
  return (
    <div role="status" aria-label="Loading" className="fixed inset-0 animate-in fade-in fill-mode-both delay-200 duration-300">
      <OpenSky />
    </div>
  );
}
