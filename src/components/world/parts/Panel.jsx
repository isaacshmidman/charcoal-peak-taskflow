// @ts-nocheck
/**
 * @file The panel at the side of the mountain while something is being done
 * on it: the clock of a climb, camp, the lookout, the guides' board. On a
 * phone it is at the foot, with the land over it. It tells the picture how
 * much of it is covered, so what matters stays in sight.
 */
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { useMedia } from "@/hooks/useMedia";
import { useSize } from "@/hooks/useSize";
import { setSound, useSound } from "@/lib/climb/sound";
import { MOUNTAIN_PATH } from "@/lib/world/parts";
import { cn } from "@/lib/utils";

export const partButton = "grid h-10 w-10 shrink-0 place-items-center rounded-full outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sun-400";

/** Keep what the picture is about out from under a panel of this size. */
export function useCover(stage, ref, { width, height }) {
  const wide = useMedia("(min-width: 640px)");
  useEffect(() => { stage?.cover(wide ? { left: width + 24 } : { bottom: height + (window.innerHeight - (ref.current?.getBoundingClientRect().bottom ?? window.innerHeight)) }); }, [stage, ref, wide, width, height]);
  useEffect(() => () => stage?.cover({}), [stage]);
}

export default function Panel({ stage, label, back = MOUNTAIN_PATH, backTo = "The mountain", tools, className, children, ...rest }) {
  const loud = useSound();
  const [box, size] = useSize();
  useCover(stage, box, size);
  return (
    <section ref={box} data-hud aria-label={label} className={cn("world-part dark", className)} {...rest}>
      <div className="world-part-top">
        <Link to={back} className="world-part-back"><ArrowLeft aria-hidden="true" className="h-4 w-4" />{backTo}</Link>
        <span className="ml-auto flex">
          {tools}
          <button type="button" className={partButton} aria-pressed={loud} aria-label="Sound" title={loud ? "Turn sound off" : "Turn sound on"} onClick={() => setSound(!loud)}>
            {loud ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </span>
      </div>
      <div className="world-part-body">{children}</div>
    </section>
  );
}
