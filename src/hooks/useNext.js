// @ts-check
/**
 * @file What to do next, by the one rule there is for it (lib/climb/
 * fetch.js): the same task, for the same reason, whether the mountain says
 * it or the dog is sent for it.
 */
import { useMemo } from "react";
import { useClimb } from "@/components/climb/ClimbContext";
import { useSky } from "@/hooks/useSky";
import { findsFor } from "@/lib/climb/fetch";

/** Everything that could be next, the best first. By the real time, wherever the sun has been dragged to. */
export function useFinds() {
  const { tasks, priorities, hidden, todayStart } = useClimb();
  const { real } = useSky();
  return useMemo(() => findsFor({ tasks, priorities, hiddenCalendars: hidden, todayStart, minutes: real }), [tasks, priorities, hidden, todayStart, real]);
}
