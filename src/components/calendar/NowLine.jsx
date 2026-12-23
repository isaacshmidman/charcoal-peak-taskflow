// @ts-check
/** @file The line across the hours at now, with the sun on its end, or the moon once the sun has set. */
import SunMoon from "@/components/sky/SunMoon";
import { useSky } from "@/hooks/useSky";
import { cn } from "@/lib/utils";

/** @param {{ hourHeight: number, className?: string }} props */
export default function NowLine({ hourHeight, className }) {
  const { minutes, up } = useSky();
  return (
    <div
      data-testid="calendar-now"
      className={cn("pointer-events-none absolute z-10 h-0.5 -translate-y-1/2 rounded-full bg-[#e2521f] shadow-[0_0_0_1px_rgb(255_255_255/0.35)]", className)}
      style={{ top: (minutes / 60) * hourHeight }}
    >
      <SunMoon up={up} size={20} className="absolute -left-2.5 top-1/2 -translate-y-1/2" />
    </div>
  );
}
