// @ts-check
/** @file What is said when something that lives in another calendar is moved: where it is, with a way there. */
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { cantMoveMessage, openThere } from "@/lib/calendar-move";

/** @param {any} task */
export function refuseMove(task) {
  const there = openThere(task);
  showDeleteToast({
    label: cantMoveMessage(task),
    hideUndo: true,
    duration: 8000,
    action: there && { label: there.label, run: () => window.open(there.url, "_blank", "noopener,noreferrer") },
  });
}
