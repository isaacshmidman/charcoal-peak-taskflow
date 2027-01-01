/**
 * @file The line under "Today": how many are left, how many are done (which
 * leads to Completed), and after six in the evening a quiet way to camp.
 */
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useSky } from "@/hooks/useSky";
import { toDateStr } from "@/lib/dates";
import { isViewShown } from "@/lib/navigation";
import { climbShown } from "@/lib/climb/shown";
import { CAMP_PATH } from "@/lib/world/parts";

/** The day "End the day" was last pressed, on this device. */
const SEEN_KEY = "campSeen";
const EVENING = 18 * 60;
const link = "rounded underline underline-offset-2 hover:text-ink-900 dark:hover:text-ink-50";

export default function TodaySub({ open, done }) {
  // The clock's own time, not the light the person may be holding.
  const { real } = useSky();
  const today = toDateStr(new Date());
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY));
  const evening = real >= EVENING && seen !== today && climbShown();
  const finished = `${done} done`;
  return (
    <>
      {open} task{open !== 1 ? "s" : ""}
      {done > 0 && <>, {isViewShown("/Completed") ? <Link to="/Completed" className={link}>{finished}</Link> : finished}</>}
      {evening && (
        <>
          {" · "}
          <Link to={CAMP_PATH} className={link} onClick={() => { localStorage.setItem(SEEN_KEY, today); setSeen(today); }}>End the day</Link>
        </>
      )}
    </>
  );
}
