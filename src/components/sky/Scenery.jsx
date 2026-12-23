// @ts-check
/**
 * @file The picture behind every page: the sky, the sun or moon in its
 * place, and the hills. It stays still while the page moves over it.
 *
 * On a wide screen most pages are a sheet of paper to its right, and it
 * keeps to the left of them (`--picture`). On the pages that are all
 * picture (Home, the board, the calendar) it fills the window.
 */
import { memo } from "react";
import Company from "@/components/company/Company";
import { footOf } from "@/lib/sky";
import { cn } from "@/lib/utils";
import { useMedia } from "@/hooks/useMedia";
import { Birds, Hills, Journey, Stars } from "./Scene";

/** Hills for the tall narrow picture beside a page. @type {import("./Scene").Hill[]} */
const BESIDE = [
  { on: 0, y: 545, amp: 170, seed: 31 },
  { on: 1, y: 640, amp: 120, seed: 8 },
  { on: 2, y: 735, amp: 80, seed: 22, trees: 12, treeHeight: 40 },
  { on: 4, y: 822, amp: 44, seed: 13, trees: 20, treeHeight: 64 },
];

/** The nearest of them, to stand on. */
const NEAREST = footOf({ ...BESIDE[3], width: 560, height: 900, from: 740 });

/** Far hills for a page that is all picture: the page brings its own near ones. @type {import("./Scene").Hill[]} */
const WHOLE = [
  { on: 0, y: 620, amp: 150, seed: 11 },
  { on: 1, y: 720, amp: 110, seed: 17 },
  { on: 2, y: 812, amp: 60, seed: 29, trees: 26, treeHeight: 34 },
];

/** @param {{ whole: boolean, bare?: boolean, narrowToo?: boolean, doing?: import("@/components/climb/engine/company").Doing }} props  `narrowToo`: behind the page on a phone as well.  `bare`: only the sky, for a page that draws its own land and sun. `doing`: what the climber does on its nearest hill */
function Scenery({ whole, bare = false, narrowToo = false, doing }) {
  // Between a phone and a wide screen, Notes has its list at the left and paper over the rest.
  const narrow = useMedia("(min-width: 640px) and (max-width: 1023px)");
  return (
    <div
      aria-hidden="true"
      data-testid="scenery"
      className={cn("sky pointer-events-none fixed inset-y-0 left-0 z-0 overflow-hidden", whole ? "right-0" : narrowToo ? "w-full lg:w-[var(--picture)]" : "hidden w-[var(--picture)] lg:block")}
    >
      <Stars />
      {!bare && (
        <>
          {/* On a page that is all picture the sun keeps to the strip of
              sky between the page's header and its hills. */}
          {whole ? <Journey size={58} glow={0.55} unit="px" top={246} bottom={272} /> : <Journey size={76} top={narrowToo ? 24 : 20} bottom={56} />}
          {!whole && <Birds style={{ left: "58%", top: "30%" }} />}
          <Hills hills={whole ? WHOLE : BESIDE} height={900} width={whole ? 1440 : 560} />
          {doing && <Company doing={doing} on={4} {...NEAREST} spot={narrow ? 0.12 : 0.55} size={0.92} pressable={false} />}
        </>
      )}
    </div>
  );
}
export default memo(Scenery);

/** Hills for the band of sky above a page on a phone. @type {import("./Scene").Hill[]} */
const BAND = [
  { on: 0, y: 46, amp: 50, seed: 31 },
  { on: 1, y: 66, amp: 38, seed: 8 },
  { on: 2, y: 82, amp: 24, seed: 14, trees: 20, treeHeight: 22 },
];

const BAND_LAND = footOf({ ...BAND[2], width: 700, height: 100, from: 0 });

/**
 * The foot of the sky, under a page's title on a phone or a tablet: hills,
 * with the sun or moon over them, and then the paper begins. What it
 * holds stands behind the hills, and the climber (`doing`) on them.
 */
export const SkyBand = memo(function SkyBand(/** @type {{ children?: import("react").ReactNode, doing?: import("@/components/climb/engine/company").Doing }} */ { children, doing = "stroll" }) {
  // On a wide screen the band is only hidden, and there is a picture for them there.
  const shown = useMedia("(max-width: 1023px)");
  return (
    <div className="sky-band relative !mt-0 -mx-[var(--gutter)] h-[92px] overflow-hidden lg:hidden" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 50%, var(--sky-low))" }}>
      <div aria-hidden="true">
        <Stars />
        <Journey size={34} top={16} bottom={52} />
        {children}
        <Hills hills={BAND} height={100} width={700} />
      </div>
      {shown && <Company doing={doing} on={2} {...BAND_LAND} spot={0.7} size={0.56} />}
    </div>
  );
});
