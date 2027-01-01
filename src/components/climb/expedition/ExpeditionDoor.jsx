// @ts-nocheck
/**
 * @file From a tag to its expedition: how far up it is, or, for a tag with
 * enough still to do, a way to make it one. For the pages that show one tag.
 */
import { Link } from "react-router-dom";
import { Flag, MountainSnow } from "lucide-react";
import { useClimb } from "@/components/climb/ClimbContext";
import { useExpeditions } from "@/hooks/useExpeditions";
import { stepsOf } from "@/lib/climb/expedition";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { expeditionPath, setOffPath } from "@/lib/world/parts";

/** The way there from this tag, or null where there is none to offer. Also for a menu. */
export function useExpeditionDoor(tag) {
  const { tasks, shown } = useClimb();
  const { all, ready } = useExpeditions();
  if (!shown || !tag || !ready) return null;
  const way = all.find((e) => e.name === tag);
  if (!way && stepsOf(tag, tasks).filter((t) => t.status !== "done").length < 2) return null;
  return { way, to: way ? expeditionPath(tag) : setOffPath(tag) };
}

export default function ExpeditionDoor({ tag, className }) {
  const door = useExpeditionDoor(tag);
  if (!door) return null;
  const { way, to } = door;
  return (
    <Link to={to} title={way ? undefined : "A goal with a day to be done by, made of this tag's tasks"} className={cn(buttonVariants({ variant: "outline" }), "h-9 gap-1.5", className)}>
      {way ? <><Flag className="h-4 w-4" aria-hidden="true" />{way.at} of {way.total} steps up</> : <><MountainSnow className="h-4 w-4" aria-hidden="true" />Make it an expedition</>}
    </Link>
  );
}
