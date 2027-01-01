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
import { partOf } from "@/lib/world/parts";
import { tellCompany } from "@/components/company/company-news";
import ExpeditionNews from "./expedition/ExpeditionNews";
import FinishBurst from "./FinishBurst";

const Climb = createContext(null);
const NONE = [];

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

  // What is late is the weather, on the mountain and over every page.
  useEffect(() => { if (ready) setGloom(route.late / 7); }, [ready, route.late]);

  // Where the last press was, so the metres can rise from it.
  const press = useRef({ x: 0, y: 0, at: 0 });
  useEffect(() => {
    const onPointer = (e) => { press.current = { x: e.clientX, y: e.clientY, at: Date.now() }; };
    const onKey = () => {
      const box = document.activeElement?.getBoundingClientRect?.();
      press.current = { x: box ? box.left + Math.min(40, box.width / 2) : window.innerWidth / 2, y: box ? box.top : window.innerHeight / 2, at: Date.now() };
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
    setBurst({ key: Date.now(), x: press.current.x, y: press.current.y, metres, top: route.at === route.stops.length, name: route.name, climbed: route.climbed });
  }, [route, ready, justPressed]);

  const value = useMemo(
    () => ({ route, ready, shown, tasks, priorities, hidden, todayStart }),
    [route, ready, shown, tasks, priorities, hidden, todayStart],
  );
  return (
    <Climb.Provider value={value}>
      {children}
      {shown && <ExpeditionNews justPressed={justPressed} />}
      {shown && <FinishBurst burst={burst} onGone={() => setBurst(null)} />}
    </Climb.Provider>
  );
}
