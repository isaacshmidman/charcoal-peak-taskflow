// @ts-check
/** @file One street of the village on the near hill, a window lit for each task finished today. */
import { memo } from "react";
import { Village } from "@/components/sky/Scene";
import { hillPath, ridge } from "@/lib/sky";
import { cn } from "@/lib/utils";

const W = 560;
const H = 96;
const LINE = ridge({ width: W, y: 72, amp: 14, seed: 13 });

/** The hill it is on, to stand on. */
export const VILLAGE = { line: LINE, width: W, height: H };

/** @param {{ lights: number, homes?: number, className?: string }} props */
function VillageRow({ lights, homes = 9, className }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" data-testid="village-row" data-lights={lights} className={cn("pointer-events-none h-full w-full", className)}>
      <Village line={LINE} homes={homes} lights={lights} on={4} from={90} to={470} size={1.25} />
      <path d={hillPath(LINE, H)} fill="var(--rim-4)" />
      <path d={hillPath(LINE, H, 8, 8)} fill="var(--hill-4)" />
    </svg>
  );
}
export default memo(VillageRow);
