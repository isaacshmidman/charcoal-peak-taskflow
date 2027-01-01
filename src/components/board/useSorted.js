// @ts-nocheck
/** @file A group's tasks in the board's chosen order. One comparator for every task list: lib/task-sort.js. */
import { useMemo } from "react";
import { compareTasks } from "@/lib/task-sort";

/** The same order outside a column, for counting what a Shift-press takes in. */
export function sortTasks(tasks, { sorts, priorityOrderMap, calendarIndexByKey }) {
  return [...tasks].sort((a, b) => {
    for (const sort of sorts) {
      const result = compareTasks(a, b, sort, { priorityOrderMap, calendarIndexByKey });
      if (result !== 0) return result;
    }
    return 0;
  });
}

export function useSorted(tasks, { sorts, priorityOrderMap, calendarIndexByKey }) {
  return useMemo(
    () => sortTasks(tasks, { sorts, priorityOrderMap, calendarIndexByKey }),
    [tasks, sorts, priorityOrderMap, calendarIndexByKey],
  );
}
