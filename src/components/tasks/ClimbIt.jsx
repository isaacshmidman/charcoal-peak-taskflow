// @ts-nocheck
/**
 * @file "Climb it", on a task wherever it is listed: to the mountain, with
 * a clock and this one thing (components/world/parts/Climbing.jsx). Not on
 * what is finished, not on another calendar's events, and not for someone
 * who turned the climb off.
 */
import { useEffect, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { MountainSnow } from "lucide-react";
import { climbShown, subscribeToClimbShown } from "@/lib/climb/shown";
import { climbPath } from "@/lib/world/parts";
import { isReadOnlyTask } from "@/lib/task-filters";
import { cn } from "@/lib/utils";

export default function ClimbIt({ task, words = false, className, onClick = undefined, tip = true }) {
  const routed = useInRouterContext();
  const [shown, setShown] = useState(climbShown);
  useEffect(() => subscribeToClimbShown(() => setShown(climbShown())), []);
  if (!routed || !shown || !task?.id || task.status === "done" || task.external_kind === "event" || isReadOnlyTask(task)) return null;
  return (
    <Link
      to={climbPath(task.id)}
      aria-label={words ? undefined : `Climb ${task.title || "it"}`}
      // `tip={false}`: something else says what it is.
      title={words || !tip ? undefined : "Climb it, with a timer"}
      data-testid={`climb-it-${task.id}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onClick?.(e); }}
      className={cn("inline-flex shrink-0 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring/50", className)}
    >
      <MountainSnow aria-hidden="true" className="h-4 w-4" />
      {words && "Climb it"}
    </Link>
  );
}
