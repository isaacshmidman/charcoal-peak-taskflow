// @ts-nocheck
/** @file A group's tasks in the board's chosen order. One comparator for every task list: lib/task-sort.js. */
import { useMemo } from "react";
import { compareTasks } from "@/lib/task-sort";

export function useSorted(tasks, { sorts, priorityOrderMap, calendarIndexByKey }) {
  return useMemo(
    () =>
      [...tasks].sort((a, b) => {
        for (const sort of sorts) {
          const result = compareTasks(a, b, sort, { priorityOrderMap, calendarIndexByKey });
          if (result !== 0) return result;
        }
        return 0;
      }),
    [tasks, sorts, priorityOrderMap, calendarIndexByKey],
  );
}
