// @ts-nocheck
/**
 * @file Tomorrow's hours and events, beside camp while tomorrow is being
 * chosen, drawn as Today draws a day (day/DayColumn.jsx). On a wide screen
 * it stands next to the panel; otherwise it is in the panel, by the bag.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { apiClient } from "@/api/apiClient";
import { DayStrip, stripHeight } from "@/components/day/DayColumn";
import { useTaskDialogs } from "@/components/tasks/useTaskDialogs";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { useMedia } from "@/hooks/useMedia";
import { useTodayStart } from "@/hooks/useTodayStart";
import { scheduleToday } from "@/lib/home-blocks";
import { usePanelSlot } from "./usePanelSlot";

const HEAD = 44;

/** Where the panel is, to stand next to it. */
function useBeside(slot, wide) {
  const [box, setBox] = useState(null);
  useEffect(() => {
    const panel = wide && slot?.closest("[data-testid=camp]");
    if (!panel) { setBox(null); return undefined; }
    const measure = () => {
      const { right, top } = panel.getBoundingClientRect();
      setBox({ left: right + 12, top, room: window.innerHeight - top - 24 });
    };
    measure();
    // The panel comes in with a move and grows with what is in it.
    const watcher = new ResizeObserver(measure);
    watcher.observe(panel);
    window.addEventListener("resize", measure);
    return () => { watcher.disconnect(); window.removeEventListener("resize", measure); };
  }, [slot, wide]);
  return box;
}

function Tomorrow({ slot }) {
  const todayStart = useTodayStart();
  const day = useMemo(() => addDays(todayStart, 1), [todayStart]);
  const { hidden } = useCalendarOrderState();
  // With the calendar's events, which the climb itself leaves out.
  const { data: everything = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
  });
  const rows = useMemo(() => scheduleToday(everything, day, hidden), [everything, day, hidden]);
  const ui = useTaskDialogs(everything);
  const box = useBeside(slot, useMedia("(min-width: 1024px)"));
  const height = box ? Math.min(box.room - HEAD, Math.max(440, stripHeight(rows))) : stripHeight(rows);

  const picture = (
    <section aria-label="Tomorrow's hours and events" data-testid="camp-hours" className="dark overflow-hidden rounded-2xl bg-[var(--hill-5)] text-ink-50">
      <h2 className="flex items-center px-3.5 text-[15px] font-semibold" style={{ height: HEAD }}>Tomorrow, {format(day, "EEE, MMM d")}</h2>
      <DayStrip rows={rows} day={day} height={height} onOpen={ui.edit} />
    </section>
  );

  return (
    <>
      {box
        ? createPortal(<div data-hud className="fixed z-[6] w-72" style={{ left: box.left, top: box.top }}>{picture}</div>, document.body)
        : createPortal(<div className="mt-3">{picture}</div>, slot)}
      {ui.dialogs}
    </>
  );
}

export default function CampHours() {
  // After the bag's own heading, above what is in it. Gone once the fire is out.
  const slot = usePanelSlot('[data-testid="camp"] section[aria-label="Tomorrow\'s bag"]', (bag, made) => bag.firstElementChild.after(made));
  return slot ? <Tomorrow slot={slot} /> : null;
}
