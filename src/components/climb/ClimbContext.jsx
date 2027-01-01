// @ts-nocheck
/**
 * @file Today's climb, for the whole app: worked out once (lib/climb/
 * metres.js) and shared by the page itself, the little climber in the
 * navigation and Home. It is also where the app notices that something
 * was just finished, on whatever page, and says how far up that got you.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { useTodayStart } from "@/hooks/useTodayStart";
import { excludeExternalEvents } from "@/lib/task-filters";
import { awaitingFirstAnswer } from "@/lib/loading";
import { routeFor } from "@/lib/climb/metres";
import { setGloom } from "@/hooks/useSky";
import { climbShown, subscribeToClimbShown } from "@/lib/climb/shown";
import * as sound from "@/lib/climb/sound";
import { usePitchNotice } from "@/lib/climb/pitch-notice";
import { useStayAwake } from "@/lib/climb/wake";
import { partOf } from "@/lib/world/parts";
import { tellCompany } from "@/components/company/company-news";
import ExpeditionNews from "./expedition/ExpeditionNews";
import CampHours from "./CampHours";
import FinishBurst from "./FinishBurst";
import OnTheClock from "./OnTheClock";
import PutDown from "./PutDown";

const Climb = createContext(null);
const TICK = "[role=checkbox], input[type=checkbox]";
/** The tick box that was pressed, where it is now (it may be gone a moment later). */
const tickBox = (from) => from?.closest?.(TICK)?.getBoundingClientRect() || null;
const NONE = [];
/** A DOMRect keeps its numbers where spreading it would lose them. */
const plain = ({ left, right, top, height }) => ({ left, right, top, height });
/**
 * The end of the row that was pressed, where the date is: what a phone has
 * room to write the metres over. Null when the press was on no task's row.
 */
const rowEnd = (from) => {
  const row = from?.closest?.("[data-row-id], [data-testid^='compact-task-']");
  if (!row) return null;
  const date = row.querySelector("[data-row-date]")?.getBoundingClientRect();
  if (date?.width) return { right: date.right, middle: date.top + date.height / 2, width: date.width };
  const line = (row.querySelector(TICK) || row).getBoundingClientRect();
  return { right: row.getBoundingClientRect().right - 8, middle: line.top + line.height / 2, width: 0 };
};

/** @returns {{ route: import("@/lib/climb/metres").Route, ready: boolean, shown: boolean, tasks: any[], priorities: any[], hidden: Set<string>, todayStart: Date }} */
export const useClimb = () => useContext(Climb);

/** A finish counts as the person's own, here and now, for this long after they pressed something. */
const JUST_PRESSED = 2500;

export function ClimbProvider({ children }) {
  const query = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
    select: excludeExternalEvents,
  });
  const { data: priorities = NONE } = useQuery({
    queryKey: ["priorities"],
    queryFn: () => apiClient.entities.Priority.list("order", 50),
  });
  const tasks = query.data || NONE;
  const ready = !awaitingFirstAnswer(query);
  const { hidden } = useCalendarOrderState();
  const todayStart = useTodayStart();
  const [shown, setShown] = useState(climbShown);
  useEffect(() => subscribeToClimbShown(() => setShown(climbShown())), []);

  const route = useMemo(
    () => routeFor({ tasks, priorities, hiddenCalendars: hidden, todayStart }),
    [tasks, priorities, hidden, todayStart],
  );

  // Here, so the end of the clock is told on whatever page you are on.
  usePitchNotice();
  useStayAwake();

  // What is late is the weather, on the mountain and over every page.
  useEffect(() => { if (ready) setGloom(route.late / 7); }, [ready, route.late]);

  // Where the last press was, so the metres can come up beside it.
  const press = useRef({ box: null, at: 0 });
  useEffect(() => {
    const onPointer = (e) => { press.current = { box: { ...plain(tickBox(e.target) || { left: e.clientX, right: e.clientX, top: e.clientY, height: 0 }), end: rowEnd(e.target) }, at: Date.now() }; };
    const onKey = () => {
      // A key ticks the row the keyboard is on, so its box is where to look.
      const on = document.activeElement;
      const box = tickBox(on) || tickBox(on?.querySelector?.(TICK)) || (on !== document.body && on?.getBoundingClientRect?.());
      press.current = { box: box ? { ...plain(box), end: rowEnd(on) } : press.current.box, at: Date.now() };
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  const justPressed = useCallback(() => Date.now() - press.current.at <= JUST_PRESSED, []);

  const [burst, setBurst] = useState(null);
  const before = useRef(null);
  useEffect(() => {
    const was = before.current;
    before.current = ready ? route : null;
    // Only something finished just now, by hand: not yesterday turning into
    // today, and not what another device or an AI app finished meanwhile.
    if (!was || !ready || was.day !== route.day || route.at <= was.at) return;
    if (!justPressed()) return;
    const metres = route.climbed - was.climbed;
    if (metres <= 0) return;
    tellCompany("hooray");
    if (!["climb", "way"].includes(partOf(new URLSearchParams(window.location.search)).part)) sound.ledge();
    setBurst({ key: Date.now(), box: press.current.box, metres, top: route.at === route.stops.length, name: route.name, climbed: route.climbed });
  }, [route, ready, justPressed]);

  const value = useMemo(
    () => ({ route, ready, shown, tasks, priorities, hidden, todayStart }),
    [route, ready, shown, tasks, priorities, hidden, todayStart],
  );
  return (
    <Climb.Provider value={value}>
      {children}
      <OnTheClock />
      <PutDown tasks={tasks} />
      <CampHours />
      {shown && <ExpeditionNews justPressed={justPressed} />}
      {shown && <FinishBurst burst={burst} onGone={() => setBurst(null)} />}
    </Climb.Provider>
  );
}
