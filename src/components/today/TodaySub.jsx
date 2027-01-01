/**
 * @file The line under "Today": how many are left, how many are done (which
 * leads to Completed), and after six in the evening a quiet way to camp,
 * until camp has been opened that day (hooks/useCampSeen.js).
 */
import React from "react";
import { Link } from "react-router-dom";
import { useSky } from "@/hooks/useSky";
import { campSeenToday } from "@/hooks/useCampSeen";
import { isViewShown } from "@/lib/navigation";
import { climbShown } from "@/lib/climb/shown";
import { CAMP_PATH } from "@/lib/world/parts";

export const EVENING = 18 * 60;
const link = "rounded underline underline-offset-2 hover:text-ink-900 dark:hover:text-ink-50";

export default function TodaySub({ open, done }) {
  // The clock's own time, not the light the person may be holding.
  const { real } = useSky();
  const evening = real >= EVENING && !campSeenToday() && climbShown();
  const finished = `${done} done`;
  return (
    <>
      {open} task{open !== 1 ? "s" : ""}
      {done > 0 && <>, {isViewShown("/Completed") ? <Link to="/Completed" className={link}>{finished}</Link> : finished}</>}
      {evening && (
        <>
          {" · "}
          <Link to={CAMP_PATH} className={link} title="Look back, and choose tomorrow">End the day</Link>
        </>
      )}
    </>
  );
}
