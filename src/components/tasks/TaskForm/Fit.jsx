// @ts-check
/**
 * @file A name in the first of its forms that fits: "Monday, next week", and
 * with less room or larger words "Mon, next week", never a cut-off
 * "Monday, next…". The longest form is what a screen reader always says.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** @param {{ says: string[], className?: string }} props  `says`: longest first */
export default function Fit({ says, className }) {
  const ref = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const [at, setAt] = useState(0);
  // The room it was measured in: a change of it starts again from the longest.
  const [room, setRoom] = useState("");
  const all = says.join("|");

  useLayoutEffect(() => setAt(0), [all, room]);
  // No dependencies: after every form is drawn it is measured again.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.scrollWidth > el.clientWidth && at < says.length - 1) setAt(at + 1);
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const look = () => setRoom(`${el.clientWidth}x${el.clientHeight}`);
    const observer = new ResizeObserver(look);
    observer.observe(el);
    // The app's own typeface arriving changes the words' width, not the room's.
    document.fonts?.ready.then(() => setRoom("fonts"));
    return () => observer.disconnect();
  }, []);

  const shown = says[Math.min(at, says.length - 1)];
  return (
    <span ref={ref} className={cn("block truncate", className)}>
      {shown === says[0] ? shown : (
        <>
          <span className="sr-only">{says[0]}</span>
          <span aria-hidden="true">{shown}</span>
        </>
      )}
    </span>
  );
}
