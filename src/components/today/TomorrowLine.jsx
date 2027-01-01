/**
 * @file In the evening, at the foot of Today: how much tomorrow holds and
 * when it starts, leading to tomorrow in the calendar.
 */
import { Link } from "react-router-dom";
import { addDays } from "date-fns/addDays";
import { ChevronRight } from "lucide-react";
import { sayTime } from "@/lib/clock";
import { toDateStr } from "@/lib/dates";
import { isViewShown, placePath } from "@/lib/navigation";
import { compareTaskTime, parseTaskTime } from "@/lib/sort-helpers";

/** @param {{ tasks: any[], todayStart: Date }} props  `tasks`: the open ones, subtasks aside */
export default function TomorrowLine({ tasks, todayStart }) {
  const day = toDateStr(addDays(todayStart, 1));
  const due = tasks.filter((task) => task.due_date === day);
  if (!due.length) return null;
  const [first] = due.filter((task) => parseTaskTime(task.task_time) != null).sort((a, b) => compareTaskTime(a.task_time, b.task_time));
  const words = `Tomorrow: ${due.length} task${due.length === 1 ? "" : "s"}${first ? `, first at ${sayTime(first.task_time)}` : ""}`;
  const look = "mt-1 inline-flex min-h-11 items-center gap-1 rounded text-[15px] text-ink-200";
  return (
    <div data-testid="tomorrow-line" data-print-hide>
      {isViewShown("/Calendar") ? (
        <Link to={`${placePath("/Calendar")}?view=day&day=${day}`} className={`${look} underline-offset-4 hover:text-ink-50 hover:underline`}>
          {words}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : (
        <p className={look}>{words}</p>
      )}
    </div>
  );
}
